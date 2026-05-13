const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()

  try {
    const userRes = await db.collection('users').where({ openid: OPENID }).get()

    if (userRes.data.length > 0) {
      return {
        code: 0,
        msg: '登录成功',
        data: { userInfo: userRes.data[0], openid: OPENID }
      }
    }

    // 新用户注册，赠送 100 自律币
    const newUser = {
      openid: OPENID,
      nickname: '新用户',
      avatarUrl: '',
      coin_balance: 100,
      total_checkins: 0,
      total_success: 0,
      total_coins_won: 0,
      createdAt: db.serverDate(),
      lastSignInDate: ''
    }

    const addRes = await db.collection('users').add({ data: newUser })

    // 记录注册奖励流水
    await db.collection('coin_transactions').add({
      data: {
        user_id: OPENID,
        type: 'income',
        amount: 100,
        reason: '新用户注册奖励',
        room_id: null,
        createdAt: db.serverDate()
      }
    })

    newUser._id = addRes._id
    return {
      code: 0,
      msg: '注册成功',
      data: { userInfo: newUser, openid: OPENID }
    }
  } catch (err) {
    return { code: -1, msg: '登录失败: ' + err.message }
  }
}
