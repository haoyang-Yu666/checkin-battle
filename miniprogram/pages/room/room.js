const app = getApp()
const cloud = require('../../utils/cloud.js')
const { getToday, daysRemaining, formatDate } = require('../../utils/util.js')

const PAGE_SIZE = 20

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
    likedRecordIds: [],
    // pagination
    recordPage: 0,
    hasMoreRecords: true,
    loadingMore: false,
    // 打卡弹窗
    showCheckinModal: false,
    checkinImages: [],   // 本地临时路径数组，最多3张
    checkinText: '',
    // 受邀加入
    inviteRoomId: '',
    // 倒计时
    countdownText: '',
    // 奖池动画
    showCoinAnim: false
  },

  _countdownTimer: null,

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

  onUnload: function () {
    if (this._countdownTimer) {
      clearInterval(this._countdownTimer)
      this._countdownTimer = null
    }
  },

  // ========== 数据加载 ==========

  loadRoom: async function (roomId) {
    try {
      const data = await cloud.callFunction('loadRoom', { roomId })

      const {
        room, records, todayChecked,
        likedRecordIds, activeCount, daysLeft
      } = data

      const openid = app.globalData.openid
      const isCreator = room.creator_id === openid
      const member = room.members.find(m => m.openid === openid)
      const isEliminated = member && member.status === 'eliminated'

      const statusMap = { preparing: '准备中', ongoing: '进行中', finished: '已结束' }

      // 构建成员状态
      const membersWithStatus = room.members.map(m => ({
        ...m,
        todayChecked: (records || []).some(r => r.user_id === m.openid && r.date === getToday())
      }))

      // 奖池动画
      const showCoinAnim = room.status === 'ongoing'

      this.setData({
        room,
        statusText: statusMap[room.status],
        daysLeft,
        activeCount,
        isCreator,
        isEliminated,
        todayChecked,
        membersWithStatus,
        records: records || [],
        likedRecordIds: likedRecordIds || [],
        recordPage: 1,
        hasMoreRecords: (records || []).length >= PAGE_SIZE,
        showCoinAnim
      })

      // 倒计时
      if (room.status === 'ongoing') {
        this.startCountdown(room)
      }
    } catch (err) {
      console.error('加载房间失败', err)
    }
  },

  // ========== 分页加载更多记录 ==========

  onLoadMore: async function () {
    if (this.data.loadingMore || !this.data.hasMoreRecords) return

    this.setData({ loadingMore: true })

    try {
      const data = await cloud.callFunction('loadRoom', {
        roomId: this.data.roomId,
        page: this.data.recordPage + 1,
        pageSize: PAGE_SIZE
      })

      const newRecords = data.records || []
      this.setData({
        records: this.data.records.concat(newRecords),
        recordPage: this.data.recordPage + 1,
        hasMoreRecords: newRecords.length >= PAGE_SIZE,
        loadingMore: false
      })
    } catch (err) {
      this.setData({ loadingMore: false })
    }
  },

  // ========== 倒计时 ==========

  startCountdown: function (room) {
    if (this._countdownTimer) {
      clearInterval(this._countdownTimer)
    }

    const updateCountdown = () => {
      const now = new Date()
      const deadline = room.checkin_deadline || '23:59'
      const [h, m] = deadline.split(':').map(Number)
      const target = new Date(now)
      target.setHours(h, m, 0, 0)

      if (target <= now) {
        this.setData({ countdownText: '今日打卡已截止' })
        return
      }

      const diff = target - now
      const hours = Math.floor(diff / 3600000)
      const minutes = Math.floor((diff % 3600000) / 60000)
      const seconds = Math.floor((diff % 60000) / 1000)
      this.setData({
        countdownText: `${hours}时${minutes}分${seconds}秒`
      })
    }

    updateCountdown()
    this._countdownTimer = setInterval(updateCountdown, 1000)
  },

  // ========== 邀请加入 ==========

  handleInvite: async function (roomId) {
    const openid = app.globalData.openid
    if (!openid) {
      app.userInfoReadyCallback = () => {
        this.handleInvite(roomId)
      }
      return
    }

    try {
      const data = await cloud.callFunction('loadRoom', { roomId })
      const room = data.room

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

  // ========== 操作 ==========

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
    this.setData({ showCheckinModal: false, checkinImages: [], checkinText: '' })
  },

  // ========== 多图选择 ==========

  onChooseImage: function (e) {
    const index = e.currentTarget.dataset.index
    const currentImages = this.data.checkinImages
    const remaining = 3 - currentImages.length

    if (remaining <= 0) {
      wx.showToast({ title: '最多上传3张图片', icon: 'none' })
      return
    }

    wx.chooseMedia({
      count: index !== undefined ? 1 : remaining,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const newPaths = res.tempFiles.map(f => f.tempFilePath)
        let updated
        if (typeof index === 'number') {
          // 替换指定位置
          updated = [...currentImages]
          updated[index] = newPaths[0]
        } else {
          // 追加
          updated = currentImages.concat(newPaths).slice(0, 3)
        }
        this.setData({ checkinImages: updated })
      }
    })
  },

  onRemoveImage: function (e) {
    const index = e.currentTarget.dataset.index
    const updated = [...this.data.checkinImages]
    updated.splice(index, 1)
    this.setData({ checkinImages: updated })
  },

  onPreviewCheckinImage: function (e) {
    const index = e.currentTarget.dataset.index
    wx.previewImage({
      current: this.data.checkinImages[index],
      urls: this.data.checkinImages
    })
  },

  onCheckinTextInput: function (e) {
    this.setData({ checkinText: e.detail.value })
  },

  // ========== 提交打卡 ==========

  onSubmitCheckin: async function () {
    const { checkinImages, checkinText, roomId } = this.data
    if (checkinImages.length === 0 || !checkinText) return

    wx.showLoading({ title: '上传中...', mask: true })

    try {
      // 逐个上传图片到云存储
      const uploadTasks = checkinImages.map((filePath, i) => {
        const cloudPath = `checkin/${roomId}/${app.globalData.openid}_${Date.now()}_${i}.jpg`
        return wx.cloud.uploadFile({ cloudPath, filePath }).then(res => res.fileID)
      })
      const imageUrls = await Promise.all(uploadTasks)

      // 调用打卡云函数
      await cloud.callFunction('checkin', {
        roomId,
        imageUrls,
        content: checkinText
      }, { showLoading: false })

      wx.hideLoading()
      wx.showToast({ title: '打卡成功！', icon: 'success' })
      this.setData({ showCheckinModal: false, checkinImages: [], checkinText: '' })
      this.loadRoom(roomId)
    } catch (err) {
      wx.hideLoading()
    }
  },

  // ========== 点赞 ==========

  onLike: async function (e) {
    const recordId = e.detail.recordId
    const currentLiked = this.data.likedRecordIds
    const isLiked = currentLiked.indexOf(recordId) !== -1

    try {
      await cloud.callFunction('likeCheckin', { recordId })

      // 更新本地状态
      const updatedLiked = isLiked
        ? currentLiked.filter(id => id !== recordId)
        : currentLiked.concat([recordId])

      const records = this.data.records.map(r => {
        if (r._id === recordId) {
          return {
            ...r,
            likeCount: Math.max(0, (r.likeCount || 0) + (isLiked ? -1 : 1))
          }
        }
        return r
      })

      this.setData({
        likedRecordIds: updatedLiked,
        records
      })
    } catch (err) {}
  },

  // ========== 评论 ==========

  onComment: function (e) {
    const recordId = e.detail.recordId
    wx.showModal({
      title: '发表评论',
      editable: true,
      placeholderText: '说点什么...',
      success: async (res) => {
        if (res.confirm && res.content && res.content.trim()) {
          try {
            await cloud.callFunction('commentCheckin', {
              recordId,
              content: res.content.trim()
            })
            wx.showToast({ title: '评论成功', icon: 'success' })
            // 更新本地评论数
            const records = this.data.records.map(r => {
              if (r._id === recordId) {
                return {
                  ...r,
                  commentCount: (r.commentCount || 0) + 1,
                  comments: (r.comments || []).concat([{
                    user_nickname: app.globalData.userInfo.nickName || '我',
                    content: res.content.trim()
                  }])
                }
              }
              return r
            })
            this.setData({ records })
          } catch (err) {}
        }
      }
    })
  },

  // ========== 加载评论列表 ==========

  onLoadComments: async function (e) {
    const recordId = e.detail.recordId
    try {
      const data = await cloud.callFunction('commentCheckin', {
        recordId,
        action: 'list'
      })
      const records = this.data.records.map(r => {
        if (r._id === recordId) {
          return { ...r, comments: data.comments || [] }
        }
        return r
      })
      this.setData({ records })
    } catch (err) {}
  },

  // ========== 分享 ==========

  onShareAppMessage: function () {
    return {
      title: `来参加「${this.data.room.title}」打卡挑战！`,
      path: `/pages/room/room?inviteRoomId=${this.data.roomId}`,
      imageUrl: ''
    }
  }
})
