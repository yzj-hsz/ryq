import { useEffect, useState } from 'react'
import { adminRequest } from '../../api'
import { FieldEditor, SectionIntro, SimpleTable } from '../components'

export function ColorCardSection() {
  const [dimensions, setDimensions] = useState<any[]>([])
  const [presets, setPresets] = useState<any[]>([])
  const [optionForm, setOptionForm] = useState<any>({ dimension_id: '', name: '', sort_order: 0 })
  const [presetForm, setPresetForm] = useState<any>({
    fabric_option_id: '',
    pattern_option_id: '',
    mordant_option_id: '',
    time_option_id: '',
    image_url: '',
  })

  const load = () => {
    Promise.all([
      adminRequest<{ dimensions: any[] }>('/color-card/options'),
      adminRequest<{ items: any[] }>('/color-card/presets'),
    ]).then(([optionRes, presetRes]) => {
      setDimensions(optionRes.dimensions || [])
      setPresets(presetRes.items || [])
    })
  }

  useEffect(() => {
    load()
  }, [])

  const flatOptions = dimensions.flatMap((dimension) =>
    (dimension.options || []).map((option: any) => ({
      ...option,
      dimension_id: dimension.id,
      dimension_name: dimension.name,
    })),
  )

  const saveOption = async () => {
    if (!window.confirm('确认新增色卡选项吗？')) return
    await adminRequest('/color-card/options', 'POST', {
      dimension_id: Number(optionForm.dimension_id),
      name: optionForm.name,
      sort_order: Number(optionForm.sort_order || 0),
    })
    setOptionForm({ dimension_id: '', name: '', sort_order: 0 })
    load()
  }

  const deleteOption = async (id: number) => {
    if (!window.confirm('确认删除该色卡选项吗？')) return
    await adminRequest(`/color-card/options/${id}`, 'DELETE')
    load()
  }

  const savePreset = async () => {
    if (!window.confirm('确认新增色卡预设吗？')) return
    await adminRequest('/color-card/presets', 'POST', {
      fabric_option_id: Number(presetForm.fabric_option_id),
      pattern_option_id: Number(presetForm.pattern_option_id),
      mordant_option_id: Number(presetForm.mordant_option_id),
      time_option_id: Number(presetForm.time_option_id),
      image_url: presetForm.image_url,
    })
    setPresetForm({
      fabric_option_id: '',
      pattern_option_id: '',
      mordant_option_id: '',
      time_option_id: '',
      image_url: '',
    })
    load()
  }

  return (
    <div className='stack'>
      <SectionIntro title='色卡工具管理' description='管理色卡选项维度和四维组合预设效果图。' />
      <div className='two-col'>
        <div className='panel'>
          <div className='panel-title'>新增色卡选项</div>
          <FieldEditor
            field={{
              key: 'dimension_id',
              label: '所属维度',
              type: 'select',
              options: dimensions.map((item) => ({ label: item.name, value: String(item.id) })),
            }}
            value={optionForm.dimension_id}
            onChange={(value) => setOptionForm({ ...optionForm, dimension_id: value })}
          />
          <FieldEditor field={{ key: 'name', label: '选项名称', type: 'text' }} value={optionForm.name} onChange={(value) => setOptionForm({ ...optionForm, name: value })} />
          <FieldEditor field={{ key: 'sort_order', label: '排序', type: 'number' }} value={optionForm.sort_order} onChange={(value) => setOptionForm({ ...optionForm, sort_order: value })} />
          <div className='form-actions'>
            <button className='primary-btn' onClick={saveOption}>新增选项</button>
          </div>
          <SimpleTable
            columns={[
              { key: 'dimension_name', label: '维度' },
              { key: 'name', label: '选项名' },
              { key: 'sort_order', label: '排序' },
              { key: '__actions', label: '操作' },
            ]}
            rows={flatOptions.map((item) => ({
              ...item,
              __actions: <button className='link-btn danger' onClick={() => deleteOption(item.id)}>删除</button>,
            }))}
          />
        </div>
        <div className='panel'>
          <div className='panel-title'>新增预设效果图</div>
          {(['fabric_option_id', 'pattern_option_id', 'mordant_option_id', 'time_option_id'] as const).map((key) => (
            <FieldEditor
              key={key}
              field={{
                key,
                label: key,
                type: 'select',
                options: flatOptions.map((item) => ({ label: `${item.dimension_name} / ${item.name}`, value: String(item.id) })),
              }}
              value={presetForm[key]}
              onChange={(value) => setPresetForm({ ...presetForm, [key]: value })}
            />
          ))}
          <FieldEditor field={{ key: 'image_url', label: '效果图', type: 'image' }} value={presetForm.image_url} onChange={(value) => setPresetForm({ ...presetForm, image_url: value })} />
          <div className='form-actions'>
            <button className='primary-btn' onClick={savePreset}>新增预设</button>
          </div>
          <SimpleTable
            columns={[
              { key: 'fabric_option_id', label: '布料' },
              { key: 'pattern_option_id', label: '纹样' },
              { key: 'mordant_option_id', label: '媒染剂' },
              { key: 'time_option_id', label: '时长' },
              { key: 'image_url', label: '效果图' },
            ]}
            rows={presets}
          />
        </div>
      </div>
    </div>
  )
}
