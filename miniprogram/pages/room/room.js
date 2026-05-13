const app = getApp()
const cloud = require('../../utils/cloud.js')
const { getToday, daysRemaining, formatDate } = require('../../utils/util.js')

Page({
  data: {
    roomId: '',
    room: {},
    statusText: '',
    daysLeft: 0,
    activeCount: 0,
    isCreator: false,
    isEliminated: false,
    todayChecked: false,
    membersWithStatus: [],
    records: [],
    // 打卡弹窗
    showCheckinModal: false,
    checkinImage: '',
    checkinText: '',
    // 受邀加入
    inviteRoomId: ''
  },

  onLoad: function (options) {
    if (options.id) {
      this.setData({ roomId: options.id })
      this.loadRoom(options.id)
    }
    if (options.inviteRoomId) {
      this.setData({ inviteRoomId: options.inviteRoomId })
      this.handleInvite(options.inviteRoomId)
    }
  },

  onShow: function () {
    if (this.data.roomId) {
      this.loadRoom(this.data.roomId)
    }
  },

  loadRoom: async function (roomId) {
    try {
      const db = wx.cloud.database()
      const roomRes = await db.collection('rooms').doc(roomId).get()
      const room = roomRes.data

      const openid = app.globalData.openid
      const isCreator = room.creator_id === openid
      const member = room.members.find(m => m.openid === openid)
      const isEliminated = member && member.status === 'eliminated'

      // 计算状态
      const statusMap = { preparing: '准备中', ongoing: '进行中', finished: '已结束' }
      const activeMembers = room.members.filter(m => m.status === 'active')
      let daysLeft = 0
      if (room.status === 'ongoing' && room.end_date) {
        daysLeft = daysRemaining(room.end_date)
      }

      // 获取打卡记录
      const todayStr = getToday()
      const recordsRes = await db.collection('records')
        .where({ room_id: roomId })
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get()

      // 检查今日打卡
      const todayRecords = recordsRes.data.filter(r => r.date === todayStr)
      const todayChecked = todayRecords.some(r => r.user_id === openid)

      // 构建成员状态（含今日打卡信息）
      const membersWithStatus = room.members.map(m => ({
        ...m,
        todayChecked: todayRecords.some(r => r.user_id === m.openid)
      }))

      this.setData({
        room,
        statusText: statusMap[room.status],
        daysLeft,
        activeCount: activeMembers.length,
        isCreator,
        isEliminated,
        todayChecked,
        membersWithStatus,
        records: recordsRes.data
      })
    } catch (err) {
      console.error('加载房间失败', err)
      wx.showToast({ title: '加载失败', icon: 'none' })
    }
  },

  handleInvite: async function (roomId) {
    const openid = app.globalData.openid
    if (!openid) {
      // 等待登录完成
      app.userInfoReadyCallback = () => {
        this.handleInvite(roomId)
      }
      return
    }

    // 检查是否已在房间中
    try {
      const db = wx.cloud.database()
      const roomRes = await db.collection('rooms').doc(roomId).get()
      const room = roomRes.data

      if (room.members.find(m => m.openid === openid)) {
        this.setData({ roomId })
        this.loadRoom(roomId)
        return
      }

      wx.showModal({
        title: '加入打卡局',
        content: `主题：${room.title}\n周期：${room.duration}天\n押金：${room.bet_coin}自律币\n\n确认加入？`,
        success: async (res) => {
          if (res.confirm) {
            try {
              await cloud.callFunction('joinRoom', { roomId }, { loadingText: '加入中...' })
              wx.showToast({ title: '加入成功！', icon: 'success' })
              this.setData({ roomId })
              this.loadRoom(roomId)
            } catch (err) {
              // 错误已处理
            }
          }
        }
      })
    } catch (err) {
      wx.showToast({ title: '房间不存在', icon: 'none' })
    }
  },

  onStartRoom: async function () {
    try {
      await cloud.callFunction('startRoom', { roomId: this.data.roomId }, { loadingText: '开始中...' })
      wx.showToast({ title: '对赌开始！', icon: 'success' })
      this.loadRoom(this.data.roomId)
    } catch (err) {}
  },

  onCheckin: function () {
    this.setData({ showCheckinModal: true })
  },

  onCloseModal: function () {
    this.setData({ showCheckinModal: false, checkinImage: '', checkinText: '' })
  },

  onChooseImage: function () {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        this.setData({ checkinImage: res.tempFiles[0].tempFilePath })
      }
    })
  },

  onCheckinTextInput: function (e) {
    this.setData({ checkinText: e.detail.value })
  },

  onSubmitCheckin: async function () {
    const { checkinImage, checkinText, roomId } = this.data
    if (!checkinImage || !checkinText) return

    wx.showLoading({ title: '上传中...' })

    try {
      // 上传图片到云存储
      const cloudPath = `checkin/${roomId}/${app.globalData.openid}_${Date.now()}.jpg`
      const uploadRes = await wx.cloud.uploadFile({
        cloudPath,
        filePath: checkinImage
      })

      // 调用打卡云函数
      await cloud.callFunction('checkin', {
        roomId,
        imageUrl: uploadRes.fileID,
        content: checkinText
      }, { showLoading: false })

      wx.hideLoading()
      wx.showToast({ title: '打卡成功！', icon: 'success' })
      this.setData({ showCheckinModal: false, checkinImage: '', checkinText: '' })
      this.loadRoom(roomId)
    } catch (err) {
      wx.hideLoading()
      // 错误已处理
    }
  },

  onShareAppMessage: function () {
    return {
      title: `来参加「${this.data.room.title}」打卡挑战！`,
      path: `/pages/room/room?inviteRoomId=${this.data.roomId}`,
      imageUrl: ''
    }
  }
})
