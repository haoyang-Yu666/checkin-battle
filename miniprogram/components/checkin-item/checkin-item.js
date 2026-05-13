Component({
  properties: {
    record: {
      type: Object,
      value: {}
    }
  },

  methods: {
    onImageTap: function () {
      if (this.properties.record.image_url) {
        wx.previewImage({
          current: this.properties.record.image_url,
          urls: [this.properties.record.image_url]
        })
      }
    }
  }
})
