const app = getApp()
const cloud = require('../../utils/cloud.js')
const { getToday } = require('../../utils/util.js')

Page({
  data: {
    userInfo: null,
    rooms: [],
    loaded: false,
    signedIn: false,
    coinAnimating: false
  },

  onShow: function () {
    this.setData({ themeClass: app.getThemeClass() })
    this.loadData()
  },

  loadData: async function () {
    try {
      const data = await cloud.callFunction('getUserInfo', { action: 'home' })
      const { userInfo, rooms } = data

      // Query today's check-in records for each ongoing room
      const today = getToday()
      const ongoingRooms = (rooms || []).filter(r => r.status === 'ongoing')

      if (ongoingRooms.length > 0) {
        try {
          const checkData = await cloud.callFunction('batchGetTodayCheckin', {
            roomIds: ongoingRooms.map(r => r._id),
            date: today
          }, { showLoading: false })
          const checkedMap = checkData.checkedMap || {}
          rooms.forEach(room => {
            if (room.status === 'ongoing') {
              room._todayChecked = !!checkedMap[room._id]
            }
          })
        } catch (err) {
          // Fallback: if batch query fails, mark as unchecked
          console.warn('批量查询今日签到失败，使用默认值', err)
          rooms.forEach(room => {
            if (room.status === 'ongoing') {
              room._todayChecked = false
            }
          })
        }
      }

      const wasLoaded = this.data.loaded
      this.setData({
        userInfo,
        rooms,
        loaded: true,
        signedIn: userInfo.lastSignInDate === today
      })
      app.globalData.userInfo = userInfo

      // Coin balance change animation
      if (wasLoaded && this.data.userInfo &&
          userInfo.coin_balance !== this.data.userInfo.coin_balance) {
        this.setData({ coinAnimating: true })
        setTimeout(() => this.setData({ coinAnimating: false }), 600)
      }
    } catch (err) {
      console.error('加载数据失败', err)
      this.setData({ loaded: true })
    }
  },

  onSignIn: async function () {
    if (this.data.signedIn) return
    try {
      const data = await cloud.callFunction('dailySignIn', {}, {
        loadingText: '签到中...'
      })
      wx.showToast({ title: `签到成功！+${data.reward}自律币`, icon: 'success' })
      this.setData({
        signedIn: true,
        'userInfo.coin_balance': data.newBalance,
        coinAnimating: true
      })
      setTimeout(() => this.setData({ coinAnimating: false }), 600)
    } catch (err) {
      // 云函数内部已处理错误提示
    }
  },

  onCreateRoom: function () {
    wx.navigateTo({ url: '/pages/create/create' })
  },

  onJoinRoom: function () {
    wx.navigateTo({ url: '/pages/join/join' })
  },

  onViewRank: function () {
    wx.switchTab({ url: '/pages/rank/rank' })
  },

  onViewHistory: function () {
    wx.navigateTo({ url: '/pages/history/history' })
  },

  onViewRank: function () {
    wx.switchTab({ url: '/pages/rank/rank' })
  },

  onRoomTap: function (e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({ url: `/pages/room/room?id=${id}` })
  },

  onPullDownRefresh: function () {
    this.loadData().then(() => wx.stopPullDownRefresh())
  }
})
