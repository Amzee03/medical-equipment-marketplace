import { apiClient } from "../api-client";

export interface Address {
  id: number;
  label: string;
  recipient_name: string;
  phone: string;
  full_address: string;
  city: string;
  province: string;
  postal_code: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface AddressFormData {
  label: string;
  recipient_name: string;
  phone: string;
  full_address: string;
  city: string;
  province: string;
  postal_code: string;
  is_default?: boolean;
}

export const fetchAddresses = async (): Promise<Address[]> => {
  const response = await apiClient.get<{ data: Address[] }>("/api/addresses");
  return response.data.data;
};

export const createAddress = async (data: AddressFormData): Promise<Address> => {
  const response = await apiClient.post<{ message: string; data: Address }>("/api/addresses", data);
  return response.data.data;
};

export const updateAddress = async ({ id, data }: { id: number; data: AddressFormData }): Promise<Address> => {
  const response = await apiClient.patch<{ message: string; data: Address }>(`/api/addresses/${id}`, data);
  return response.data.data;
};

export const deleteAddress = async (id: number): Promise<void> => {
  await apiClient.delete(`/api/addresses/${id}`);
};
