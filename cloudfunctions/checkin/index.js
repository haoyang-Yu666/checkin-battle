const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { roomId, imageUrl, content } = event

  if (!roomId || !imageUrl || !content) {
    return { code: -1, msg: '请填写打卡内容并上传图片' }
  }

  try {
    // 获取房间信息
    const roomRes = await db.collection('rooms').doc(roomId).get()
    const room = roomRes.data

    if (!room || room.status !== 'ongoing') {
      return { code: -1, msg: '房间未在进行中' }
    }

    // 检查是否是成员
    const member = room.members.find(m => m.openid === OPENID)
    if (!member) {
      return { code: -1, msg: '你不是该房间成员' }
    }

    if (member.status === 'eliminated') {
      return { code: -1, msg: '你已被淘汰，无法打卡' }
    }

    // 今日日期
    const today = new Date()
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

    // 检查今日是否已打卡
    const existRes = await db.collection('records').where({
      room_id: roomId,
      user_id: OPENID,
      date: todayStr
    }).count()

    if (existRes.total > 0) {
      return { code: -1, msg: '今日已打卡' }
    }

    // 写入打卡记录
    await db.collection('records').add({
      data: {
        room_id: roomId,
        user_id: OPENID,
        user_nickname: member.nickname,
        user_avatarUrl: member.avatarUrl,
        image_url: imageUrl,
        content,
        date: todayStr,
        createdAt: db.serverDate()
      }
    })

    // 更新用户累计打卡次数
    await db.collection('users').where({ openid: OPENID }).update({
      data: { total_checkins: db.command.inc(1) }
    })

    // 打卡奖励：+2 自律币
    const reward = 2
    await db.collection('users').where({ openid: OPENID }).update({
      data: { coin_balance: db.command.inc(reward) }
    })

    await db.collection('coin_transactions').add({
      data: {
        user_id: OPENID,
        type: 'income',
        amount: reward,
        reason: '打卡奖励',
        room_id: roomId,
        createdAt: db.serverDate()
      }
    })

    return { code: 0, msg: '打卡成功！', data: { reward } }
  } catch (err) {
    return { code: -1, msg: '打卡失败: ' + err.message }
  }
}
