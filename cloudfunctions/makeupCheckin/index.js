const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { roomId, date, imageUrls, content } = event

  if (!roomId || !date || !imageUrls || !imageUrls.length || !content) {
    return { code: -1, msg: '请填写补卡内容并上传图片' }
  }

  try {
    const roomRes = await db.collection('rooms').doc(roomId).get()
    const room = roomRes.data

    if (room.status !== 'ongoing') return { code: -1, msg: '房间未在进行中' }

    const member = room.members.find(m => m.openid === OPENID)
    if (!member) return { code: -1, msg: '你不是该房间成员' }

    // 检查本周期是否已用过补卡
    const makeupRes = await db.collection('makeup_records').where({
      user_id: OPENID,
      room_id: roomId
    }).count()

    if (makeupRes.total > 0) return { code: -1, msg: '本周期补卡机会已用完' }

    // 检查该日是否未打卡
    const existRes = await db.collection('records').where({
      room_id: roomId, user_id: OPENID, date
    }).count()
    if (existRes.total > 0) return { code: -1, msg: '该日已有打卡记录' }

    // 扣费 = 房间押金的50%
    const cost = Math.floor((room.bet_coin || 0) * 0.5)
    if (cost > 0) {
      const userRes = await db.collection('users').where({ openid: OPENID }).get()
      const user = userRes.data[0]
      if ((user.coin_balance || 0) < cost) {
        return { code: -1, msg: `自律币不足，补卡需 ${cost} 自律币` }
      }
      await db.collection('users').where({ openid: OPENID }).update({
        data: { coin_balance: _.inc(-cost) }
      })
      await db.collection('coin_transactions').add({
        data: {
          user_id: OPENID, type: 'expense', amount: cost,
          reason: '补卡消费', room_id: roomId, createdAt: db.serverDate()
        }
      })
    }

    // 写入打卡记录
    await db.collection('records').add({
      data: {
        room_id: roomId, user_id: OPENID,
        user_nickname: member.nickname, user_avatarUrl: member.avatarUrl,
        image_urls: imageUrls, image_url: imageUrls[0] || '',
        content, date, is_makeup: true,
        createdAt: db.serverDate()
      }
    })

    // 记录补卡使用
    await db.collection('makeup_records').add({
      data: {
        user_id: OPENID, room_id: roomId, date,
        cost, createdAt: db.serverDate()
      }
    })

    return { code: 0, msg: '补卡成功！', data: { cost } }
  } catch (err) {
    return { code: -1, msg: '补卡失败: ' + err.message }
  }
}
