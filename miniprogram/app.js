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
        const result = res.result.data || res.result
        this.globalData.userInfo = result.userInfo
        this.globalData.openid = result.openid

        // 以数据库实际数据为准：昵称为默认值或无头像就跳登录页
        const userInfo = result.userInfo
        const needLogin = !userInfo || !userInfo.nickname || userInfo.nickname === '新用户' || !userInfo.avatarUrl
        if (needLogin) {
          wx.redirectTo({ url: '/pages/guide/guide' })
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
    openid: null,
    theme: ''  // 'dark' / 'light' / ''(跟随系统)
  },

  // 获取主题 class 名，各页面 onShow 时调用
  getThemeClass: function () {
    const saved = wx.getStorageSync('theme') || ''
    if (saved === 'dark') return 'dark'
    if (saved === 'light') return 'light'
    // 跟随系统
    try {
      const sys = wx.getSystemInfoSync()
      return sys.theme === 'dark' ? 'dark' : ''
    } catch (e) {
      return ''
    }
  }
})
