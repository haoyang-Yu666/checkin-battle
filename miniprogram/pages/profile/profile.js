const cloud = require('../../utils/cloud.js')

Page({
  data: {
    userInfo: {},
    transactions: []
  },

  onShow: function () {
    this.loadProfile()
  },

  loadProfile: async function () {
    try {
      const data = await cloud.callFunction('getUserInfo', { action: 'profile' })
      // 格式化时间显示
      const transactions = data.transactions.map(t => {
        if (t.createdAt) {
          const d = new Date(t.createdAt)
          t.createdAt = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
        }
        return t
      })
      this.setData({
        userInfo: data.userInfo,
        transactions
      })
    } catch (err) {
      console.error('加载个人信息失败', err)
    }
  }
})
