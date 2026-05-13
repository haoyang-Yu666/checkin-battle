Component({
  properties: {
    userInfo: { type: Object, value: {} },
    checkinDays: { type: Number, value: 0 },
    streakDays: { type: Number, value: 0 },
    imageUrl: { type: String, value: '' },
    roomTitle: { type: String, value: '' }
  },

  methods: {
    onGenerate: function () {
      const query = wx.createSelectorQuery().in(this)
      query.select('#shareCanvas').fields({ node: true, size: true }).exec((res) => {
        const canvas = res[0].node
        const ctx = canvas.getContext('2d')
        const dpr = wx.getWindowInfo().pixelRatio

        canvas.width = 600 * dpr
        canvas.height = 900 * dpr
        ctx.scale(dpr, dpr)

        // 背景
        const gradient = ctx.createLinearGradient(0, 0, 600, 900)
        gradient.addColorStop(0, '#4A90D9')
        gradient.addColorStop(1, '#357ABD')
        ctx.fillStyle = gradient
        this.roundRect(ctx, 0, 0, 600, 900, 24)
        ctx.fill()

        // 标题
        ctx.fillStyle = '#FFFFFF'
        ctx.font = 'bold 36px sans-serif'
        ctx.textAlign = 'center'
        ctx.fillText('打卡成就', 300, 80)

        // 日期
        const today = new Date()
        const dateStr = `${today.getFullYear()}.${String(today.getMonth() + 1).padStart(2, '0')}.${String(today.getDate()).padStart(2, '0')}`
        ctx.font = '24px sans-serif'
        ctx.fillStyle = 'rgba(255,255,255,0.7)'
        ctx.fillText(dateStr, 300, 120)

        // 打卡图片
        if (this.data.imageUrl) {
          const img = canvas.createImage()
          img.onload = () => {
            ctx.save()
            this.roundRect(ctx, 60, 160, 480, 400, 16)
            ctx.clip()
            ctx.drawImage(img, 60, 160, 480, 400)
            ctx.restore()

            this.drawBottom(ctx)
          }
          img.src = this.data.imageUrl
        } else {
          // 无图片占位
          ctx.fillStyle = 'rgba(255,255,255,0.15)'
          this.roundRect(ctx, 60, 160, 480, 400, 16)
          ctx.fill()

          ctx.fillStyle = 'rgba(255,255,255,0.5)'
          ctx.font = '48px sans-serif'
          ctx.fillText('📸', 300, 380)

          this.drawBottom(ctx)
        }
      })
    },

    drawBottom: function (ctx) {
      const info = this.data.userInfo || {}

      // 统计区
      ctx.fillStyle = 'rgba(255,255,255,0.15)'
      this.roundRect(ctx, 60, 590, 480, 120, 16)
      ctx.fill()

      ctx.fillStyle = '#FFD700'
      ctx.font = 'bold 40px sans-serif'
      ctx.textAlign = 'center'
      ctx.fillText(`${this.data.checkinDays}`, 180, 645)
      ctx.fillText(`${this.data.streakDays}`, 420, 645)

      ctx.fillStyle = 'rgba(255,255,255,0.7)'
      ctx.font = '22px sans-serif'
      ctx.fillText('总打卡天数', 180, 680)
      ctx.fillText('连续打卡', 420, 680)

      // 房间标题
      if (this.data.roomTitle) {
        ctx.fillStyle = '#FFFFFF'
        ctx.font = 'bold 28px sans-serif'
        ctx.fillText(this.data.roomTitle, 300, 770)
      }

      // 昵称
      ctx.fillStyle = 'rgba(255,255,255,0.7)'
      ctx.font = '24px sans-serif'
      ctx.fillText(info.nickname || '对赌自律室用户', 300, 820)

      // 底部标语
      ctx.fillStyle = 'rgba(255,255,255,0.5)'
      ctx.font = '20px sans-serif'
      ctx.fillText('对赌自律室 - 坚持就是胜利', 300, 870)

      // 导出图片
      wx.canvasToTempFilePath({
        canvas: this.res[0].node,
        success: (res) => {
          this.triggerEvent('generated', { tempFilePath: res.tempFilePath })
          wx.saveImageToPhotosAlbum({
            filePath: res.tempFilePath,
            success: () => wx.showToast({ title: '已保存到相册', icon: 'success' }),
            fail: () => wx.showToast({ title: '保存失败', icon: 'none' })
          })
        }
      })
    },

    roundRect: function (ctx, x, y, w, h, r) {
      ctx.beginPath()
      ctx.moveTo(x + r, y)
      ctx.lineTo(x + w - r, y)
      ctx.arcTo(x + w, y, x + w, y + r, r)
      ctx.lineTo(x + w, y + h - r)
      ctx.arcTo(x + w, y + h, x + w - r, y + h, r)
      ctx.lineTo(x + r, y + h)
      ctx.arcTo(x, y + h, x, y + h - r, r)
      ctx.lineTo(x, y + r)
      ctx.arcTo(x, y, x + r, y, r)
      ctx.closePath()
    }
  }
})
