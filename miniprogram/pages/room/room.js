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
    checkinImages: [],
    checkinText: '',
    // 受邀加入
    inviteRoomId: '',
    // 倒计时
    countdownText: '',
    // 奖池动画
    showCoinAnim: false,
    // 举报
    showReportModal: false,
    reportRecordId: '',
    reportReason: '',
    // 补卡
    showMakeupModal: false,
    makeupUsed: false,
    makeupImages: [],
    makeupText: '',
    // 续期
    showRenewalModal: false,
    renewalStatus: '',
    // 操作菜单
    showActionSheet: false,
    actions: []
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
    this.setData({ themeClass: app.getThemeClass() })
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

      const membersWithStatus = room.members.map(m => ({
        ...m,
        todayChecked: (records || []).some(r => r.user_id === m.openid && r.date === getToday())
      }))

      const showCoinAnim = room.status === 'ongoing'

      // 构建操作菜单
      const actions = []
      if (room.status === 'preparing') {
        if (isCreator) {
          actions.push({ text: '解散房间', action: 'delete', type: 'danger' })
        } else {
          actions.push({ text: '退出房间', action: 'leave', type: 'danger' })
        }
      }
      if (room.status === 'ongoing') {
        actions.push({ text: '房间聊天', action: 'chat' })
        if (!isEliminated) {
          actions.push({ text: '举报打卡', action: 'report' })
        }
        actions.push({ text: '中途退出', action: 'exit', type: 'danger' })
      }
      if (room.status === 'finished') {
        actions.push({ text: '发起续期', action: 'renew' })
      }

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
        showCoinAnim,
        actions,
        renewalStatus: room.renewalStatus || ''
      })

      if (room.status === 'ongoing') {
        this.startCountdown(room)
      }
    } catch (err) {
      console.error('加载房间失败', err)
    }
  },

  // ========== 分页加载 ==========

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
    if (this._countdownTimer) clearInterval(this._countdownTimer)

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
      this.setData({ countdownText: `${hours}时${minutes}分${seconds}秒` })
    }

    updateCountdown()
    this._countdownTimer = setInterval(updateCountdown, 1000)
  },

  // ========== 邀请加入 ==========

  handleInvite: async function (roomId) {
    const openid = app.globalData.openid
    if (!openid) {
      app.userInfoReadyCallback = () => { this.handleInvite(roomId) }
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
            } catch (err) {}
          }
        }
      })
    } catch (err) {
      wx.showToast({ title: '房间不存在', icon: 'none' })
    }
  },

  // ========== 操作 ==========

  // 复制房间ID
  onCopyRoomId: function () {
    wx.setClipboardData({
      data: this.data.roomId,
      success: () => {
        wx.showToast({ title: '房间ID已复制', icon: 'success' })
      }
    })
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
    this.setData({
      showCheckinModal: false,
      showMakeupModal: false,
      checkinImages: [],
      checkinText: '',
      makeupImages: [],
      makeupText: ''
    })
  },

  // ========== 多图选择 ==========

  onChooseImage: function (e) {
    const currentImages = this.data.checkinImages
    const remaining = 3 - currentImages.length
    if (remaining <= 0) {
      wx.showToast({ title: '最多上传3张图片', icon: 'none' })
      return
    }

    wx.chooseMedia({
      count: remaining,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const newPaths = res.tempFiles.map(f => f.tempFilePath)
        this.setData({ checkinImages: currentImages.concat(newPaths).slice(0, 3) })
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
      const uploadTasks = checkinImages.map((filePath, i) => {
        const cloudPath = `checkin/${roomId}/${app.globalData.openid}_${Date.now()}_${i}.jpg`
        return wx.cloud.uploadFile({ cloudPath, filePath }).then(res => res.fileID)
      })
      const imageUrls = await Promise.all(uploadTasks)

      await cloud.callFunction('checkin', {
        roomId, imageUrls, content: checkinText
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
      const updatedLiked = isLiked
        ? currentLiked.filter(id => id !== recordId)
        : currentLiked.concat([recordId])

      const records = this.data.records.map(r => {
        if (r._id === recordId) {
          return { ...r, likeCount: Math.max(0, (r.likeCount || 0) + (isLiked ? -1 : 1)) }
        }
        return r
      })

      this.setData({ likedRecordIds: updatedLiked, records })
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
            await cloud.callFunction('commentCheckin', { recordId, content: res.content.trim() })
            wx.showToast({ title: '评论成功', icon: 'success' })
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

  // ========== 加载评论 ==========

  onLoadComments: async function (e) {
    const recordId = e.detail.recordId
    try {
      const data = await cloud.callFunction('commentCheckin', { recordId, action: 'list' })
      const records = this.data.records.map(r => {
        if (r._id === recordId) return { ...r, comments: data.comments || [] }
        return r
      })
      this.setData({ records })
    } catch (err) {}
  },

  // ========== 操作菜单 ==========

  onMoreActions: function () {
    this.setData({ showActionSheet: true })
  },

  onActionTap: function (e) {
    const action = e.currentTarget.dataset.action
    this.setData({ showActionSheet: false })

    switch (action) {
      case 'chat':
        wx.navigateTo({ url: '/pages/chat/chat?roomId=' + this.data.roomId })
        break
      case 'report':
        this.setData({ showReportModal: true })
        break
      case 'exit':
        this.onExitRoom()
        break
      case 'leave':
        this.onLeaveRoom()
        break
      case 'delete':
        this.onDeleteRoom()
        break
      case 'renew':
        this.onRenewRoom()
        break
    }
  },

  onCloseActionSheet: function () {
    this.setData({ showActionSheet: false })
  },

  // ========== 举报 ==========

  onReportTap: function (e) {
    const recordId = e.currentTarget.dataset.id
    this.setData({ showReportModal: true, reportRecordId: recordId })
  },

  onReportReasonInput: function (e) {
    this.setData({ reportReason: e.detail.value })
  },

  onSubmitReport: async function () {
    const { reportRecordId, reportReason } = this.data
    if (!reportReason.trim()) {
      wx.showToast({ title: '请填写举报理由', icon: 'none' })
      return
    }

    try {
      await cloud.callFunction('reportCheckin', {
        recordId: reportRecordId,
        reason: reportReason.trim()
      }, { loadingText: '提交中...' })
      wx.showToast({ title: '举报已提交', icon: 'success' })
      this.setData({ showReportModal: false, reportReason: '' })
    } catch (err) {}
  },

  onCloseReport: function () {
    this.setData({ showReportModal: false, reportReason: '' })
  },

  // ========== 补卡 ==========

  onMakeupCheckin: function () {
    this.setData({ showMakeupModal: true, makeupImages: [], makeupText: '' })
  },

  onMakeupChooseImage: function () {
    const remaining = 3 - this.data.makeupImages.length
    if (remaining <= 0) return

    wx.chooseMedia({
      count: remaining,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const newPaths = res.tempFiles.map(f => f.tempFilePath)
        this.setData({ makeupImages: this.data.makeupImages.concat(newPaths).slice(0, 3) })
      }
    })
  },

  onRemoveMakeupImage: function (e) {
    const updated = [...this.data.makeupImages]
    updated.splice(e.currentTarget.dataset.index, 1)
    this.setData({ makeupImages: updated })
  },

  onMakeupTextInput: function (e) {
    this.setData({ makeupText: e.detail.value })
  },

  onSubmitMakeup: async function () {
    const { makeupImages, makeupText, roomId, room } = this.data
    if (makeupImages.length === 0 || !makeupText) return

    const cost = Math.floor((room.bet_coin || 0) * 0.5)
    if (cost > 0) {
      const confirmed = await new Promise(resolve => {
        wx.showModal({
          title: '确认补卡',
          content: `补卡需消耗 ${cost} 自律币，且本周期仅限一次。确认？`,
          success: res => resolve(res.confirm)
        })
      })
      if (!confirmed) return
    }

    wx.showLoading({ title: '上传中...', mask: true })

    try {
      const uploadTasks = makeupImages.map((filePath, i) => {
        const cloudPath = `checkin/${roomId}/makeup_${app.globalData.openid}_${Date.now()}_${i}.jpg`
        return wx.cloud.uploadFile({ cloudPath, filePath }).then(res => res.fileID)
      })
      const imageUrls = await Promise.all(uploadTasks)

      const yesterday = new Date()
      yesterday.setDate(yesterday.getDate() - 1)
      const dateStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`

      await cloud.callFunction('makeupCheckin', {
        roomId, date: dateStr, imageUrls, content: makeupText
      }, { showLoading: false })

      wx.hideLoading()
      wx.showToast({ title: '补卡成功！', icon: 'success' })
      this.setData({ showMakeupModal: false, makeupImages: [], makeupText: '' })
      this.loadRoom(roomId)
    } catch (err) {
      wx.hideLoading()
    }
  },

  // ========== 中途退出 ==========

  onExitRoom: function () {
    wx.showModal({
      title: '确认退出',
      content: '退出后押金不退，视为自动淘汰。此操作不可撤销！',
      confirmColor: '#EE5A24',
      success: async (res) => {
        if (res.confirm) {
          try {
            await cloud.callFunction('exitRoom', { roomId: this.data.roomId }, { loadingText: '处理中...' })
            wx.showToast({ title: '已退出房间', icon: 'success' })
            setTimeout(() => wx.navigateBack(), 1500)
          } catch (err) {}
        }
      }
    })
  },

  // ========== 准备中退出（退还押金） ==========

  onLeaveRoom: function () {
    wx.showModal({
      title: '确认退出',
      content: '退出后将退还你的押金。确认退出？',
      confirmColor: '#EE5A24',
      success: async (res) => {
        if (res.confirm) {
          try {
            await cloud.callFunction('leaveRoom', { roomId: this.data.roomId }, { loadingText: '处理中...' })
            wx.showToast({ title: '已退出房间', icon: 'success' })
            setTimeout(() => wx.navigateBack(), 1500)
          } catch (err) {}
        }
      }
    })
  },

  // ========== 解散房间（仅创建者） ==========

  onDeleteRoom: function () {
    wx.showModal({
      title: '确认解散',
      content: '解散后所有成员的押金将退还，此操作不可撤销！',
      confirmColor: '#EE5A24',
      success: async (res) => {
        if (res.confirm) {
          try {
            await cloud.callFunction('deleteRoom', { roomId: this.data.roomId }, { loadingText: '解散中...' })
            wx.showToast({ title: '房间已解散', icon: 'success' })
            setTimeout(() => wx.navigateBack(), 1500)
          } catch (err) {}
        }
      }
    })
  },

  // ========== 续期 ==========

  onRenewRoom: async function () {
    if (this.data.renewalStatus === 'voting') {
      wx.showToast({ title: '续期投票正在进行中', icon: 'none' })
      return
    }

    wx.showModal({
      title: '发起续期',
      content: '续期后将从投票开始，超过半数幸存成员同意后开启新一轮。押金沿用原金额。',
      success: async (res) => {
        if (res.confirm) {
          try {
            await cloud.callFunction('renewRoom', { roomId: this.data.roomId }, { loadingText: '发起中...' })
            wx.showToast({ title: '续期投票已发起', icon: 'success' })
            this.loadRoom(this.data.roomId)
          } catch (err) {}
        }
      }
    })
  },

  onRenewVote: async function (e) {
    const vote = e.currentTarget.dataset.vote
    try {
      const data = await cloud.callFunction('renewRoom', {
        roomId: this.data.roomId,
        action: 'vote',
        vote
      }, { loadingText: '投票中...' })
      wx.showToast({ title: data.msg, icon: 'success' })
      if (data.data && data.data.newRoomId) {
        setTimeout(() => {
          wx.redirectTo({ url: '/pages/room/room?id=' + data.data.newRoomId })
        }, 1500)
      } else {
        this.loadRoom(this.data.roomId)
      }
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
