const cloud = require('../../utils/cloud.js')

const TAB_TYPES = ['total', 'streak', 'coins', 'weekly']
const TAB_LABELS = ['总打卡', '连续天数', '自律币', '周榜']

Page({
  data: {
    activeTab: 0,
    tabs: TAB_LABELS,
    list: [],
    myRank: null,
    loaded: false,
    loading: false
  },

  onLoad: function () {
    const app = getApp()
    this.setData({ themeClass: app.getThemeClass() })
    this.loadRank()
  },

  onTabChange: function (e) {
    const idx = e.currentTarget.dataset.index
    if (idx === this.data.activeTab) return
    this.setData({ activeTab: idx, list: [], loaded: false })
    this.loadRank()
  },

  loadRank: async function () {
    this.setData({ loading: true })
    try {
      const type = TAB_TYPES[this.data.activeTab]
      const data = await cloud.callFunction('getRank', { type })
      this.setData({
        list: data.list,
        myRank: data.myRank,
        loaded: true,
        loading: false
      })
    } catch (err) {
      this.setData({ loaded: true, loading: false })
    }
  },

  onPullDownRefresh: function () {
    this.loadRank().then(() => wx.stopPullDownRefresh())
  }
})
