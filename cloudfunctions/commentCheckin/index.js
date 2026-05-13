const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event, context) => {
  const { OPENID } = cloud.getWXContext()
  const { recordId, content, action = 'add' } = event

  if (!recordId) {
    return { code: -1, msg: '缺少记录ID' }
  }

  try {
    if (action === 'list') {
      // 获取评论列表
      const commentsRes = await db.collection('comments')
        .where({ record_id: recordId })
        .orderBy('createdAt', 'asc')
        .limit(50)
        .get()

      return {
        code: 0,
        data: { comments: commentsRes.data }
      }
    }

    // action === 'add'
    if (!content || !content.trim()) {
      return { code: -1, msg: '评论内容不能为空' }
    }

    if (content.length > 200) {
      return { code: -1, msg: '评论最多200字' }
    }

    // 内容安全检测
    try {
      await cloud.openapi.security.msgSecCheck({
        content: content,
        scene: 1,
        version: 2
      })
    } catch (secErr) {
      return { code: -1, msg: '评论包含敏感信息' }
    }

    // 获取用户信息
    const userRes = await db.collection('users').where({ openid: OPENID }).get()
    if (userRes.data.length === 0) {
      return { code: -1, msg: '用户不存在' }
    }
    const user = userRes.data[0]

    await db.collection('comments').add({
      data: {
        record_id: recordId,
        user_id: OPENID,
        user_nickname: user.nickname || '匿名用户',
        user_avatarUrl: user.avatarUrl || '',
        content: content.trim(),
        createdAt: db.serverDate()
      }
    })

    return { code: 0, msg: '评论成功' }
  } catch (err) {
    return { code: -1, msg: '操作失败: ' + err.message }
  }
}
