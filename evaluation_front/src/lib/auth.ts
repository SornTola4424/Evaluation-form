export interface UserProfile {
  id: number;
  username: string;
  email: string;
  first_name: string | null;
  last_name: string | null;
  first_name_km: string | null;
  last_name_km: string | null;
  full_name: string;
  full_name_km: string;
  employee_code: string | null;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  date_of_birth: string | null;
  phone: string | null;
  user_type: 'STAFF' | 'STUDENT' | 'TEACHER' | 'EXTERNAL';
  status: 'ACTIVE' | 'INACTIVE' | 'SUSPENDED' | 'TERMINATED';
  language: string;
  timezone: string;
  is_staff: boolean;
  is_superuser: boolean;
  roles: string[];
  has_team?: boolean;
  department?: string;
  position?: string;
  manager?: { id: number; name: string; email: string } | null;
  avatar_url: string;
  date_joined: string;
  last_login: string | null;
}

export interface AuthSession {
  user: UserProfile | null;
  isAuthenticated: boolean;
}
