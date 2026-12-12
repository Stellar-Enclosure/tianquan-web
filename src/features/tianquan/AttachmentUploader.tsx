import { useState } from 'react'
import { DeleteOutlined, PaperClipOutlined, UploadOutlined } from '@ant-design/icons'
import { Button, Space, Tag, Upload, message } from 'antd'
import { useFeatureApi } from '../../api/tianquanClient'
import type { AttachmentRef } from './types'

export interface AttachmentListUploaderProps {
  value?: AttachmentRef[]
  onChange?: (next: AttachmentRef[]) => void
  category: string
  buttonText?: string
}

export function AttachmentListUploader({
  value = [],
  onChange,
  category,
  buttonText = '上传附件 (Ceph S3)',
}: AttachmentListUploaderProps) {
  const api = useFeatureApi()
  const [uploading, setUploading] = useState(false)
  const [msg, ctxHolder] = message.useMessage()

  const items = Array.isArray(value) ? value : []

  const handleUpload = async (file: File) => {
    setUploading(true)
    try {
      const uploaded = await api.uploadFile(file, category)
      const next: AttachmentRef[] = [
        ...items,
        {
          name: uploaded.fileName,
          url: uploaded.url,
          size: `${Math.max(1, Math.round(uploaded.size / 1024))} KB`,
        },
      ]
      onChange?.(next)
      void msg.success(`已上传至 Ceph S3：${uploaded.fileName}`)
    } catch (err) {
      void msg.error(err instanceof Error ? err.message : '附件上传失败')
    } finally {
      setUploading(false)
    }
    return false
  }

  const handleRemove = (index: number) => {
    onChange?.(items.filter((_, idx) => idx !== index))
  }

  const handleOpen = async (item: AttachmentRef & { objectKey?: string }) => {
    try {
      await api.openFile(item.objectKey || item.url || '', item.name)
    } catch (err) {
      void msg.error(err instanceof Error ? err.message : '附件下载失败')
    }
  }

  return (
    <div style={{ marginTop: 8 }}>
      {ctxHolder}
      <Space wrap size={[6, 6]}>
        {items.map((item, idx) => (
          <Tag
            key={`${item.name}-${idx}`}
            icon={<PaperClipOutlined />}
            color="geekblue"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer', padding: '2px 8px' }}
          >
            <span onClick={() => void handleOpen(item)}>{item.name}</span>
            <DeleteOutlined
              style={{ marginLeft: 4, color: '#cf1322' }}
              onClick={(e) => {
                e.stopPropagation()
                handleRemove(idx)
              }}
            />
          </Tag>
        ))}
        <Upload
          showUploadList={false}
          beforeUpload={(file) => {
            void handleUpload(file)
            return false
          }}
        >
          <Button size="small" icon={<UploadOutlined />} loading={uploading}>
            {buttonText}
          </Button>
        </Upload>
      </Space>
    </div>
  )
}

export interface AvatarUploaderProps {
  value?: string
  onChange?: (url: string) => void
}

export function AvatarUploader({ value, onChange }: AvatarUploaderProps) {
  const api = useFeatureApi()
  const [uploading, setUploading] = useState(false)
  const [msg, ctxHolder] = message.useMessage()

  return (
    <Space>
      {ctxHolder}
      <Upload
        accept="image/*"
        showUploadList={false}
        beforeUpload={(file) => {
          setUploading(true)
          void api
            .uploadFile(file, 'avatars')
            .then((uploaded) => {
              onChange?.(uploaded.url)
              void msg.success(`头像已上传至 Ceph S3：${uploaded.fileName}`)
            })
            .catch((err: unknown) => {
              void msg.error(err instanceof Error ? err.message : '头像上传失败')
            })
            .finally(() => setUploading(false))
          return false
        }}
      >
        <Button size="small" icon={<UploadOutlined />} loading={uploading}>
          {value ? '更换头像 (Ceph S3)' : '上传头像 (Ceph S3)'}
        </Button>
      </Upload>
      {value && <Tag color="green">已上传</Tag>}
    </Space>
  )
}
