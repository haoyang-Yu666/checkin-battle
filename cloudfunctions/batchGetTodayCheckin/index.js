const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { roomIds = [], date } = event
  const { OPENID } = cloud.getWXContext()

  if (!roomIds.length) {
    return { code: 0, data: { checkedMap: {} } }
  }

  try {
    const res = await db.collection('records').where({
      room_id: db.command.in(roomIds),
      user_id: OPENID,
      date: date
    }).field({ room_id: true }).get()

    const checkedMap = {}
    res.data.forEach(r => { checkedMap[r.room_id] = true })

    return { code: 0, data: { checkedMap } }
  } catch (err) {
    return { code: -1, msg: '查询失败: ' + err.message }
  }
}
