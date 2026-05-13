const { daysElapsed } = require('../../utils/util.js')

Component({
  properties: {
    room: {
      type: Object,
      value: {}
    },
    todayChecked: {
      type: Boolean,
      value: false
    }
  },

  data: {
    statusText: '',
    borderStatus: 'preparing',
    daysElapsed: 0,
    progressPercent: 0,
    progressColor: 'primary'
  },

  observers: {
    'room, todayChecked': function (room, todayChecked) {
      if (!room || !room._id) return

      const statusMap = {
        preparing: '准备中',
        ongoing: '进行中',
        finished: '已结束'
      }

      // Determine border color status
      let borderStatus = 'preparing'
      if (room.status === 'preparing') {
        borderStatus = 'preparing'
      } else if (room.status === 'ongoing') {
        borderStatus = todayChecked ? 'ongoing-checked' : 'ongoing-unchecked'
      } else if (room.status === 'finished') {
        borderStatus = 'finished'
      }

      // Calculate progress
      let elapsed = 0
      let percent = 0
      let color = 'primary'

      if (room.status === 'ongoing' || room.status === 'finished') {
        elapsed = daysElapsed(room.start_date || room.startDate)
        if (room.status === 'finished') {
          elapsed = room.duration
        }
        percent = Math.min(100, Math.round((elapsed / (room.duration || 1)) * 100))

        if (room.status === 'finished') {
          color = 'gray'
        } else if (todayChecked) {
          color = 'success'
        } else {
          color = 'warning'
        }
      }

      this.setData({
        statusText: statusMap[room.status] || '未知',
        borderStatus,
        daysElapsed: elapsed,
        progressPercent: percent,
        progressColor: color
      })
    }
  },

  methods: {
    onTap: function () {
      this.triggerEvent('tap', { id: this.properties.room._id })
    }
  }
})
