const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { roomId, content, action = 'send' } = event

  if (action === 'list') {
    const { page = 0, pageSize = 30 } = event
    const res = await db.collection('messages').where({ room_id: roomId })
      .orderBy('createdAt', 'desc')
      .skip(page * pageSize)
      .limit(pageSize)
      .get()
    return { code: 0, data: { messages: res.data.reverse() } }
  }

  if (!content || !content.trim()) return { code: -1, msg: '消息不能为空' }
  if (content.length > 500) return { code: -1, msg: '消息不能超过500字' }

  try {
    const roomRes = await db.collection('rooms').doc(roomId).get()
    const room = roomRes.data
    const member = room.members.find(m => m.openid === OPENID)
    if (!member) return { code: -1, msg: '你不是该房间成员' }

    await db.collection('messages').add({
      data: {
        room_id: roomId,
        user_id: OPENID,
        user_nickname: member.nickname,
        user_avatarUrl: member.avatarUrl,
        content: content.trim(),
        createdAt: db.serverDate()
      }
    })

    return { code: 0, msg: '发送成功' }
  } catch (err) {
    return { code: -1, msg: '发送失败: ' + err.message }
  }
}
