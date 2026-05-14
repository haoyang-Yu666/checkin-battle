const app = getApp()
const cloud = require('../../utils/cloud.js')

Page({
  data: {
    avatarUrl: '',
    avatarTempPath: '',
    nickname: '',
    canSubmit: false,
    loading: false,
    showPrivacy: false
  },

  onLoad: function () {
    this.checkPrivacy()
  },

  // ========== 隐私协议 ==========

  checkPrivacy: function () {
    if (typeof wx.getPrivacySetting === 'function') {
      wx.getPrivacySetting({
        success: res => {
          if (res.needAuthorization) {
            this.setData({ showPrivacy: true })
          }
        },
        fail: () => {
          // 接口不可用时忽略，不影响使用
        }
      })
    }
  },

  onAgreePrivacy: function () {
    this.setData({ showPrivacy: false })
  },

  onDisagreePrivacy: function () {
    this.setData({ showPrivacy: false })
    wx.showToast({ title: '需要同意隐私协议才能使用', icon: 'none' })
  },

  // ========== 头像 ==========

  onChooseAvatar: function (e) {
    const avatarUrl = e.detail.avatarUrl
    this.setData({
      avatarUrl: avatarUrl,
      avatarTempPath: avatarUrl
    })
    this.checkCanSubmit()
  },

  // ========== 昵称 ==========

  onNicknameInput: function (e) {
    this.setData({ nickname: e.detail.value })
    this.checkCanSubmit()
  },

  checkCanSubmit: function () {
    const canSubmit = !!(this.data.avatarTempPath && this.data.nickname.trim())
    this.setData({ canSubmit })
  },

  // ========== 登录 ==========

  onLogin: async function () {
    if (!this.data.canSubmit || this.data.loading) return

    this.setData({ loading: true })

    try {
      let avatarUrl = ''

      if (this.data.avatarTempPath) {
        const openid = app.globalData.openid || Date.now()
        const cloudPath = `avatars/${openid}_${Date.now()}.jpg`
        const uploadRes = await wx.cloud.uploadFile({
          cloudPath: cloudPath,
          filePath: this.data.avatarTempPath
        })
        avatarUrl = uploadRes.fileID
      }

      await cloud.callFunction('getUserInfo', {
        action: 'updateProfile',
        nickname: this.data.nickname.trim(),
        avatarUrl: avatarUrl
      }, { loadingText: '登录中...' })

      if (app.globalData.userInfo) {
        app.globalData.userInfo.nickname = this.data.nickname.trim()
        app.globalData.userInfo.avatarUrl = avatarUrl
      }

      wx.switchTab({ url: '/pages/index/index' })
    } catch (err) {
      console.error('登录失败', err)
      wx.showToast({ title: '登录失败，请重试', icon: 'none' })
      this.setData({ loading: false })
    }
  }
})
