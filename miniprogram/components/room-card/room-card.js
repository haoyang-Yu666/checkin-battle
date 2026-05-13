const { getToday } = require('../../utils/util.js')

Component({
  properties: {
    room: {
      type: Object,
      value: {}
    }
  },

  data: {
    statusText: '',
    todayChecked: false
  },

  observers: {
    'room': function (room) {
      if (!room) return

      const statusMap = {
        preparing: '准备中',
        ongoing: '进行中',
        finished: '已结束'
      }
      this.setData({
        statusText: statusMap[room.status] || '未知'
      })

      // 检查今日打卡状态（简化判断，具体由房间详情页精确判断）
      if (room.status === 'ongoing' && room._todayChecked !== undefined) {
        this.setData({ todayChecked: room._todayChecked })
      }
    }
  },

  methods: {
    onTap: function () {
      this.triggerEvent('tap', { id: this.properties.room._id })
    }
  }
})
