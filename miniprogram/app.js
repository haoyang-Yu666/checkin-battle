App({
  onLaunch: function () {
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力')
    } else {
      wx.cloud.init({
        traceUser: true
      })
    }
    this.globalData = {}
    this.login()
  },

  login: function () {
    wx.cloud.callFunction({
      name: 'login',
      data: {},
      success: res => {
        this.globalData.userInfo = res.result.userInfo
        this.globalData.openid = res.result.openid

        // 新用户引导
        const isNewUser = !res.result.userInfo || !res.result.userInfo.nickname
        if (isNewUser && !wx.getStorageSync('guideShown')) {
          wx.navigateTo({ url: '/pages/guide/guide' })
        }

        if (this.userInfoReadyCallback) {
          this.userInfoReadyCallback(res.result)
        }
      },
      fail: err => {
        console.error('登录失败', err)
      }
    })
  },

  globalData: {
    userInfo: null,
    openid: null
  }
})
