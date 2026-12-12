import { useCallback, useState } from 'react'
import type { PageStateProps, WorkspaceListPagination } from '@stellar-enclosure/stellar-enclosure-web-shared'

export interface PageMeta {
  total: number
  pageNo: number
  pageSize: number
  pages: number
  hasNext: boolean
  hasPrevious: boolean
}

export interface PageData<T> {
  records: T[]
  page: PageMeta
}

export function usePageState(initialPageSize = 10) {
  const [pageNo, setPageNo] = useState(1)
  const [pageSize, setPageSize] = useState(initialPageSize)

  const onPageChange = useCallback((nextPage: number, nextSize: number) => {
    setPageNo(nextPage)
    setPageSize((prevSize) => {
      if (prevSize !== nextSize) {
        setPageNo(1)
        return nextSize
      }
      return prevSize
    })
  }, [])

  const resetPage = useCallback(() => {
    setPageNo(1)
  }, [])

  return {
    pageNo,
    pageSize,
    onPageChange,
    resetPage,
  }
}

export function buildPageState(query: {
  error: unknown
  refetch: () => unknown
}): Omit<PageStateProps, 'children'> {
  return {
    loading: false,
    error: query.error ?? null,
    empty: false,
    onRetry: () => {
      void query.refetch()
    },
  }
}

export function buildTablePagination(
  page: PageMeta | undefined,
  pageNo: number,
  pageSize: number,
  onChange: (nextPage: number, nextSize: number) => void,
): WorkspaceListPagination {
  return {
    mode: 'page',
    current: page?.pageNo ?? pageNo,
    pageSize: page?.pageSize ?? pageSize,
    total: page?.total ?? 0,
    showSizeChanger: true,
    showQuickJumper: true,
    onChange,
  }
}
