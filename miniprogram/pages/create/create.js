const app = getApp()
const cloud = require('../../utils/cloud.js')

Page({
  data: {
    title: '',
    presetThemes: ['早起', '运动', '学习', '阅读', '健身', '背单词'],
    durations: [
      { value: 3, label: '3天挑战' },
      { value: 7, label: '7天挑战' },
      { value: 14, label: '14天挑战' },
      { value: 21, label: '21天挑战' },
      { value: 30, label: '30天挑战' }
    ],
    durationIndex: 1,
    deadlineTime: '08:00',
    coinPresets: [10, 20, 50, 100],
    betCoin: 10,
    coinBalance: 0,
    canSubmit: false
  },

  onLoad: function () {
    const userInfo = app.globalData.userInfo
    if (userInfo) {
      this.setData({ coinBalance: userInfo.coin_balance || 0 })
    }
  },

  onTitleInput: function (e) {
    this.setData({ title: e.detail.value }, this.validateForm)
  },

  onPresetTap: function (e) {
    this.setData({ title: e.currentTarget.dataset.value }, this.validateForm)
  },

  onDurationChange: function (e) {
    this.setData({ durationIndex: Number(e.detail.value) }, this.validateForm)
  },

  onTimeChange: function (e) {
    this.setData({ deadlineTime: e.detail.value }, this.validateForm)
  },

  onCoinPresetTap: function (e) {
    this.setData({ betCoin: e.currentTarget.dataset.value }, this.validateForm)
  },

  onCoinInput: function (e) {
    this.setData({ betCoin: Number(e.detail.value) || 0 }, this.validateForm)
  },

  validateForm: function () {
    const { title, betCoin, coinBalance } = this.data
    this.setData({
      canSubmit: title.trim().length > 0 && betCoin > 0 && betCoin <= coinBalance
    })
  },

  onSubmit: async function () {
    const { title, durations, durationIndex, deadlineTime, betCoin } = this.data

    if (betCoin > this.data.coinBalance) {
      wx.showToast({ title: '自律币不足，请先签到获取', icon: 'none' })
      return
    }

    try {
      const data = await cloud.callFunction('createRoom', {
        title,
        theme: title,
        duration: durations[durationIndex].value,
        deadline_time: deadlineTime,
        bet_coin: betCoin
      }, { loadingText: '创建中...' })

      wx.showToast({ title: '创建成功！', icon: 'success' })

      setTimeout(() => {
        wx.redirectTo({ url: `/pages/room/room?id=${data.roomId}` })
      }, 1000)
    } catch (err) {
      // 错误已在 cloud.js 中处理
    }
  }
})
