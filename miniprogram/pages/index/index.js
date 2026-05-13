const app = getApp()
const cloud = require('../../utils/cloud.js')
const { getToday } = require('../../utils/util.js')

Page({
  data: {
    userInfo: null,
    rooms: [],
    loaded: false,
    signedIn: false
  },

  onShow: function () {
    this.loadData()
  },

  loadData: async function () {
    try {
      const data = await cloud.callFunction('getUserInfo', { action: 'home' })
      this.setData({
        userInfo: data.userInfo,
        rooms: data.rooms,
        loaded: true,
        signedIn: data.userInfo.lastSignInDate === getToday()
      })
      app.globalData.userInfo = data.userInfo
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
        'userInfo.coin_balance': data.newBalance
      })
    } catch (err) {
      // 云函数内部已处理错误提示
    }
  },

  onCreateRoom: function () {
    wx.navigateTo({ url: '/pages/create/create' })
  },

  onRoomTap: function (e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({ url: `/pages/room/room?id=${id}` })
  },

  onPullDownRefresh: function () {
    this.loadData().then(() => wx.stopPullDownRefresh())
  }
})
