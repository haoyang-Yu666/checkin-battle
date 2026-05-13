const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { recordId } = event

  if (!recordId) {
    return { code: -1, msg: '缺少记录ID' }
  }

  try {
    // 检查是否已点赞
    const existRes = await db.collection('likes').where({
      record_id: recordId,
      user_id: OPENID
    }).get()

    if (existRes.data.length > 0) {
      // 取消点赞
      await db.collection('likes').doc(existRes.data[0]._id).remove()
      return { code: 0, data: { liked: false } }
    } else {
      // 点赞
      await db.collection('likes').add({
        data: {
          record_id: recordId,
          user_id: OPENID,
          createdAt: db.serverDate()
        }
      })
      return { code: 0, data: { liked: true } }
    }
  } catch (err) {
    return { code: -1, msg: '操作失败: ' + err.message }
  }
}
