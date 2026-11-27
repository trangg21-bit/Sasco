import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  api,
  ApiRoute,
  CreateDeviceRequest,
  DeviceView,
  HttpMethod,
  UpdateDeviceRequest,
} from "@/lib/admin-api";

export const DEVICES_QUERY_KEY = ["devices"];

export function useDevices(warehouseId?: string, type?: string) {
  return useQuery({
    queryKey: [...DEVICES_QUERY_KEY, warehouseId, type],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (warehouseId && warehouseId !== "all") params.append("warehouseId", warehouseId);
      if (type) params.append("type", type);
      const query = params.toString() ? `?${params.toString()}` : "";
      return await api<DeviceView[]>(`${ApiRoute.Devices}${query}`);
    },
  });
}

export function useCreateDevice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: CreateDeviceRequest) => {
      return await api<DeviceView>(ApiRoute.Devices, HttpMethod.Post, body);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: DEVICES_QUERY_KEY });
    },
  });
}

export function useUpdateDevice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateDeviceRequest }) => {
      return await api<DeviceView>(`${ApiRoute.Devices}/${id}`, HttpMethod.Put, body);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: DEVICES_QUERY_KEY });
    },
  });
}

export function useDeleteDevice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      return await api<{ success: boolean; id: string }>(`${ApiRoute.Devices}/${id}`, HttpMethod.Delete);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: DEVICES_QUERY_KEY });
    },
  });
}
