const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { roomId, imageUrls, content } = event

  if (!roomId || !imageUrls || !imageUrls.length || !content) {
    return { code: -1, msg: '请填写打卡内容并上传图片' }
  }

  try {
    // 内容安全检测
    try {
      await cloud.openapi.security.msgSecCheck({
        content: content,
        scene: 1,
        version: 2
      })
    } catch (secErr) {
      return { code: -1, msg: '内容包含敏感信息，请修改后重新提交' }
    }

    const roomRes = await db.collection('rooms').doc(roomId).get()
    const room = roomRes.data

    if (!room || room.status !== 'ongoing') {
      return { code: -1, msg: '房间未在进行中' }
    }

    const member = room.members.find(m => m.openid === OPENID)
    if (!member) return { code: -1, msg: '你不是该房间成员' }
    if (member.status === 'eliminated') return { code: -1, msg: '你已被淘汰，无法打卡' }

    const today = new Date()
    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

    const existRes = await db.collection('records').where({
      room_id: roomId, user_id: OPENID, date: todayStr
    }).count()

    if (existRes.total > 0) return { code: -1, msg: '今日已打卡' }

    await db.collection('records').add({
      data: {
        room_id: roomId,
        user_id: OPENID,
        user_nickname: member.nickname,
        user_avatarUrl: member.avatarUrl,
        image_urls: imageUrls,
        image_url: imageUrls[0] || '',
        content,
        date: todayStr,
        createdAt: db.serverDate()
      }
    })

    // 经验值增加
    const expReward = 5
    await db.collection('users').where({ openid: OPENID }).update({
      data: {
        total_checkins: db.command.inc(1),
        exp: db.command.inc(expReward)
      }
    })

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

    // 触发成就和等级检查（异步）
    cloud.callFunction({
      name: 'updateAchievements',
      data: { trigger: 'checkin' }
    }).catch(() => {})

    return { code: 0, msg: '打卡成功！', data: { reward, expReward } }
  } catch (err) {
    return { code: -1, msg: '打卡失败: ' + err.message }
  }
}
