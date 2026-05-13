/**
 * 云函数统一调用封装
 * 自动处理 loading 和错误提示
 */
const callFunction = (name, data = {}, options = {}) => {
  const { showLoading = true, loadingText = '加载中...' } = options

  if (showLoading) {
    wx.showLoading({ title: loadingText, mask: true })
  }

  return new Promise((resolve, reject) => {
    wx.cloud.callFunction({
      name,
      data,
      success: res => {
        if (showLoading) wx.hideLoading()
        if (res.result && res.result.code === 0) {
          resolve(res.result.data)
        } else {
          const errMsg = (res.result && res.result.msg) || '操作失败'
          wx.showToast({ title: errMsg, icon: 'none' })
          reject(new Error(errMsg))
        }
      },
      fail: err => {
        if (showLoading) wx.hideLoading()
        wx.showToast({ title: '网络异常，请重试', icon: 'none' })
        reject(err)
      }
    })
  })
}

module.exports = {
  callFunction
}
