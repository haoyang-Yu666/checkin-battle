const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { roomId } = event

  if (!roomId) {
    return { code: -1, msg: '缺少房间ID' }
  }

  try {
    const roomRes = await db.collection('rooms').doc(roomId).get()
    const room = roomRes.data

    if (!room) {
      return { code: -1, msg: '房间不存在' }
    }

    if (room.creator_id !== OPENID) {
      return { code: -1, msg: '只有发起人可以开始对赌' }
    }

    if (room.status !== 'preparing') {
      return { code: -1, msg: '房间状态不允许开始' }
    }

    if (room.members.length < 2) {
      return { code: -1, msg: '至少需要2人才能开始对赌' }
    }

    // 计算日期
    const today = new Date()
    const endDate = new Date(today)
    endDate.setDate(endDate.getDate() + room.duration - 1)

    const formatDate = (d) => {
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }

    await db.collection('rooms').doc(roomId).update({
      data: {
        status: 'ongoing',
        start_date: formatDate(today),
        end_date: formatDate(endDate)
      }
    })

    return { code: 0, msg: '对赌开始！', data: { endDate: formatDate(endDate) } }
  } catch (err) {
    return { code: -1, msg: '开始失败: ' + err.message }
  }
}
