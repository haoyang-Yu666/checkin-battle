const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { action } = event

  try {
    if (action === 'profile') {
      const userRes = await db.collection('users').where({ openid: OPENID }).get()
      if (userRes.data.length === 0) {
        return { code: -1, msg: '用户不存在' }
      }

      const user = userRes.data[0]

      // 获取收支流水（最近50条）
      const transRes = await db.collection('coin_transactions')
        .where({ user_id: OPENID })
        .orderBy('createdAt', 'desc')
        .limit(50)
        .get()

      return {
        code: 0,
        data: {
          userInfo: user,
          transactions: transRes.data
        }
      }
    }

    if (action === 'updateProfile') {
      const { nickname, avatarUrl } = event
      await db.collection('users').where({ openid: OPENID }).update({
        data: { nickname, avatarUrl }
      })
      return { code: 0, msg: '更新成功' }
    }

    // 默认：获取基本信息 + 参与的房间
    const userRes = await db.collection('users').where({ openid: OPENID }).get()
    if (userRes.data.length === 0) {
      return { code: -1, msg: '用户不存在' }
    }

    const user = userRes.data[0]

    // 获取参与的房间
    const roomsRes = await db.collection('rooms')
      .where({ 'members.openid': OPENID })
      .orderBy('createdAt', 'desc')
      .limit(20)
      .get()

    return {
      code: 0,
      data: {
        userInfo: user,
        rooms: roomsRes.data
      }
    }
  } catch (err) {
    return { code: -1, msg: '获取信息失败: ' + err.message }
  }
}
