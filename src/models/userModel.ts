export interface UserPublic {
  id: string
  name: string
  email: string
  role: 'USER' | 'ADMIN'
  temSenha: boolean
  fotoUrl: string | null
  createdAt: Date
  updatedAt: Date
}

export interface UpdateUserDTO {
  name?: string
  email?: string
  password?: string
}

export interface UpdateMeDTO extends UpdateUserDTO {
  currentPassword?: string
}
