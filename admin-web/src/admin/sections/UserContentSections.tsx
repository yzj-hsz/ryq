import { useEffect, useState } from 'react'
import { adminRequest } from '../../api'
import { SectionIntro, SimpleTable } from '../components'

export function UserTasksSection() {
  const [rows, setRows] = useState<any[]>([])

  const load = () => {
    adminRequest<{ items: any[] }>('/user-tasks').then((res) => setRows(res.items || []))
  }

  useEffect(() => {
    load()
  }, [])

  const updateStatus = async (row: any, status: string) => {
    if (!window.confirm(`确认将任务状态修改为 ${status} 吗？`)) return
    await adminRequest(`/user-tasks/${row.id}`, 'PATCH', { status })
    load()
  }

  return (
    <div className='stack'>
      <SectionIntro title='用户任务审核' description='查看用户提交作品，并对任务状态进行审核确认。' />
      <div className='panel'>
        <SimpleTable
          columns={[
            { key: 'user_name', label: '用户' },
            { key: 'task_name', label: '任务' },
            { key: 'status', label: '状态' },
            { key: 'submit_description', label: '提交说明' },
            { key: '__actions', label: '操作' },
          ]}
          rows={rows.map((row) => ({
            ...row,
            user_name: row.user?.username,
            task_name: row.task?.name,
            __actions: (
              <div className='row-actions'>
                <button className='link-btn' onClick={() => updateStatus(row, 'submitted')}>标记已提交</button>
                <button className='link-btn' onClick={() => updateStatus(row, 'completed')}>标记完成</button>
              </div>
            ),
          }))}
        />
      </div>
    </div>
  )
}

export function UserDiySection() {
  const [rows, setRows] = useState<any[]>([])

  useEffect(() => {
    adminRequest<{ items: any[] }>('/user-diy-records').then((res) => setRows(res.items || []))
  }, [])

  return (
    <div className='stack'>
      <SectionIntro title='用户 DIY 记录' description='查看用户保存的色卡和 DIY 记录预览。' />
      <div className='panel'>
        <SimpleTable
          columns={[
            { key: 'title', label: '标题' },
            { key: 'source_type', label: '来源类型' },
            { key: 'username', label: '用户' },
            { key: 'created_at', label: '创建时间' },
          ]}
          rows={rows.map((row) => ({
            ...row,
            username: row.user?.username,
          }))}
        />
      </div>
    </div>
  )
}
