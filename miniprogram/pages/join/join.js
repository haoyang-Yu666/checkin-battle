const cloud = require('../../utils/cloud.js')

Page({
  data: {
    roomId: '',
    room: null,
    loading: false,
    joined: false,
    coinBalance: 0
  },

  onLoad: function () {
    this.setData({ themeClass: getApp().getThemeClass() })
    const app = getApp()
    const userInfo = app.globalData.userInfo
    if (userInfo) {
      this.setData({ coinBalance: userInfo.coin_balance || 0 })
    }
  },

  onInputChange: function (e) {
    this.setData({ roomId: e.detail.value.trim() })
  },

  onSearch: async function () {
    const roomId = this.data.roomId
    if (!roomId) {
      wx.showToast({ title: '请输入房间ID', icon: 'none' })
      return
    }

    this.setData({ loading: true })

    try {
      const data = await cloud.callFunction('loadRoom', { roomId })
      this.setData({ room: data.room, loading: false })
    } catch (err) {
      this.setData({ loading: false, room: null })
    }
  },

  onJoin: async function () {
    const room = this.data.room
    if (!room) return

    if ((this.data.coinBalance || 0) < (room.bet_coin || 0)) {
      wx.showToast({ title: '自律币不足', icon: 'none' })
      return
    }

    wx.showModal({
      title: '确认加入',
      content: `主题：${room.title}\n周期：${room.duration}天\n押金：${room.bet_coin}自律币`,
      success: async (res) => {
        if (res.confirm) {
          try {
            await cloud.callFunction('joinRoom', { roomId: room._id }, { loadingText: '加入中...' })
            wx.showToast({ title: '加入成功！', icon: 'success' })
            this.setData({ joined: true })
            setTimeout(() => {
              wx.redirectTo({ url: '/pages/room/room?id=' + room._id })
            }, 1200)
          } catch (err) {}
        }
      }
    })
  },

  onScanCode: function () {
    wx.scanCode({
      success: (res) => {
        const path = res.result || res.path || ''
        const match = path.match(/inviteRoomId[=](\w+)/)
        if (match && match[1]) {
          this.setData({ roomId: match[1] })
          this.onSearch()
        } else {
          wx.showToast({ title: '无效的二维码', icon: 'none' })
        }
      }
    })
  }
})
