// src/admin/hooks/sanity.tsx
import {
  useMutation,
  UseMutationOptions,
  useQueryClient,
  QueryKey,
  useQuery,
  UseQueryOptions,
} from "@tanstack/react-query"
import { sdk } from "../lib/sdk"
import { FetchError } from "@medusajs/js-sdk"

type SanityDocumentShape = Record<string, any>

type SanityDocumentResponse = {
  sanity_document: SanityDocumentShape
  studio_url: string
}

/**
 * Trigger a manual sync of a Medusa product to Sanity via the admin API route.
 *
 * Usage:
 * const trigger = useTriggerSanityProductSync(productId)
 * trigger.mutate()
 */
export const useTriggerSanityProductSync = (
  id: string,
  options?: UseMutationOptions<any, FetchError, void, any>
) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () =>
      sdk.client.fetch(`/admin/sanity/documents/${id}/sync`, {
        method: "post",
      }),
    onSuccess: (data: any, variables: any, context: any) => {
      queryClient.invalidateQueries({
        queryKey: [`sanity_document`, `sanity_document_${id}`],
      })

      options?.onSuccess?.(data, variables, context)
    },
    ...options,
  })
}

/**
 * Fetch the Sanity document associated with a Medusa product.
 *
 * Returns the same shape the admin API route returns:
 * { sanity_document: Record<any, any>, studio_url: string }
 */
export const useSanityDocument = (
  id: string,
  query?: Record<any, any>,
  options?: Omit<
    UseQueryOptions<
      Record<any, any>,
      FetchError,
      SanityDocumentResponse,
      QueryKey
    >,
    "queryKey" | "queryFn"
  >
) => {
  const fetchSanityProductStatus = async (query?: Record<any, any>) => {
    return await sdk.client.fetch<Record<any, any>>(
      `/admin/sanity/documents/${id}`,
      {
        query,
      }
    )
  }

  const { data, ...rest } = useQuery({
    queryFn: async () => fetchSanityProductStatus(query),
    queryKey: [`sanity_document_${id}`],
    ...options,
  })

  return { ...data, ...rest } as {
    sanity_document?: SanityDocumentShape
    studio_url?: string
    status?: string
    data?: SanityDocumentResponse
    error?: FetchError | null
    isLoading?: boolean
    isFetching?: boolean
    refetch: () => Promise<any>
  }
}

export const useTriggerSanitySync = (options?: UseMutationOptions) => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () =>
      sdk.client.fetch(`/admin/sanity/syncs`, {
        method: "post",
      }),
    onSuccess: (data: any, variables: any, context: any) => {
      queryClient.invalidateQueries({
        queryKey: [`sanity_sync`],
      })

      options?.onSuccess?.(data, variables, context)
    },
    ...options,
  })
}

export const useSanitySyncs = (
  query?: Record<any, any>,
  options?: Omit<
    UseQueryOptions<
      Record<any, any>,
      FetchError,
      { workflow_executions: Record<any, any>[] },
      QueryKey
    >,
    "queryKey" | "queryFn"
  >
) => {
  const fetchSanitySyncs = async (query?: Record<any, any>) => {
    return await sdk.client.fetch<Record<any, any>>(`/admin/sanity/syncs`, {
      query,
    })
  }

  const { data, ...rest } = useQuery({
    queryFn: async () => fetchSanitySyncs(query),
    queryKey: [`sanity_sync`],
    ...options,
  })

  return { ...data, ...rest }
}
