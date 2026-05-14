const cloud = require('../../utils/cloud.js')

const LEVEL_EXP = [0, 0, 100, 300, 600, 1000, 1500, 2500]

function calcExpPercent(level, exp) {
  level = level || 1
  exp = exp || 0
  if (level >= 7) return 100
  const prev = LEVEL_EXP[level] || 0
  const next = LEVEL_EXP[level + 1] || 2500
  return Math.min(100, ((exp - prev) / (next - prev)) * 100)
}

Page({
  data: {
    stats: null,
    expPercent: 0,
    finishedRooms: [],
    ongoingRooms: [],
    loaded: false
  },

  onLoad: function () {
    this.setData({ themeClass: getApp().getThemeClass() })
    this.loadData()
  },

  onShow: function () {
    if (this.data.loaded) this.loadData()
  },

  loadData: async function () {
    try {
      const data = await cloud.callFunction('getHistory')
      this.setData({
        stats: data.stats,
        expPercent: calcExpPercent(data.stats.level, data.stats.exp),
        finishedRooms: data.finishedRooms,
        ongoingRooms: data.ongoingRooms,
        loaded: true
      })
    } catch (err) {
      this.setData({ loaded: true })
    }
  },

  onRoomTap: function (e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({ url: '/pages/room/room?id=' + id })
  },

  onPullDownRefresh: function () {
    this.loadData().then(() => wx.stopPullDownRefresh())
  }
})
