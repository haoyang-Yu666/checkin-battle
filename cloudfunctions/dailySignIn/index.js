const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const today = new Date()
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`

  try {
    const userRes = await db.collection('users').where({ openid: OPENID }).get()
    if (userRes.data.length === 0) {
      return { code: -1, msg: '用户不存在' }
    }

    const user = userRes.data[0]

    if (user.lastSignInDate === todayStr) {
      return { code: -1, msg: '今日已签到' }
    }

    // 更新签到状态和余额
    const reward = 5
    const expReward = 2
    await db.collection('users').doc(user._id).update({
      data: {
        lastSignInDate: todayStr,
        coin_balance: db.command.inc(reward),
        exp: db.command.inc(expReward)
      }
    })

    // 记录流水
    await db.collection('coin_transactions').add({
      data: {
        user_id: OPENID,
        type: 'income',
        amount: reward,
        reason: '每日签到奖励',
        room_id: null,
        createdAt: db.serverDate()
      }
    })

    return {
      code: 0,
      msg: '签到成功',
      data: { reward, newBalance: user.coin_balance + reward }
    }
  } catch (err) {
    return { code: -1, msg: '签到失败: ' + err.message }
  }
}
