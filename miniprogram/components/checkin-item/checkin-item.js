Component({
  properties: {
    record: {
      type: Object,
      value: {}
    },
    liked: {
      type: Boolean,
      value: false
    }
  },

  data: {
    showAllComments: false
  },

  methods: {
    // 预览图片：展示该记录的全部图片
    onImageTap: function (e) {
      const url = e.currentTarget.dataset.url
      const urls = this.properties.record.image_urls || []
      if (urls.length === 0) return

      wx.previewImage({
        current: url,
        urls: urls
      })
    },

    // 点赞
    onLikeTap: function () {
      this.triggerEvent('onLike', {
        recordId: this.properties.record._id
      })
    },

    // 评论
    onCommentTap: function () {
      this.triggerEvent('onComment', {
        recordId: this.properties.record._id
      })
    },

    // 查看全部评论
    onViewAllComments: function () {
      this.setData({ showAllComments: true })
      this.triggerEvent('onLoadComments', {
        recordId: this.properties.record._id
      })
    }
  }
})
