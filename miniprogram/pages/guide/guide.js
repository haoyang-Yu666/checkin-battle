const app = getApp()

Page({
  data: {
    current: 0,
    steps: [
      { icon: '🎯', title: '创建或加入打卡局', desc: '设定主题、周期和押金，邀请好友一起挑战' },
      { icon: '📸', title: '每日拍照打卡', desc: '在截止时间前上传打卡照片和心得' },
      { icon: '💰', title: '坚持到最后分奖池', desc: '淘汰者的押金归入奖池，幸存者平分奖金' }
    ]
  },

  onSkip: function () {
    wx.setStorageSync('guideShown', true)
    wx.navigateBack()
  },

  onNext: function () {
    if (this.data.current < this.data.steps.length - 1) {
      this.setData({ current: this.data.current + 1 })
    } else {
      wx.setStorageSync('guideShown', true)
      wx.navigateBack()
    }
  },

  onDotTap: function (e) {
    this.setData({ current: e.currentTarget.dataset.index })
  }
})
