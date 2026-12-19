import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { SymptomCheck } from './SymptomContext';
import { api } from '../lib/api';

/* Who is signed in is decided by the server, from an HttpOnly session cookie.
   Nothing here is stored in localStorage: a value there could be edited in the
   browser's dev tools to claim another identity or role. */

export type UserRole = 'patient' | 'doctor';
export type DoctorStatus = 'pending' | 'approved' | 'rejected';

export interface DoctorProfile {
  id: string;
  name: string;
  email?: string;
  role: 'doctor';
  status?: DoctorStatus;
  /** Accepted the Terms and Privacy Policy now in force (own account only). */
  termsAccepted?: boolean;
  specialty: string;
  hospital: string;
  licenseNumber: string;
  experienceYears: number;
  bio: string;
  availableDays: string[];
}

export interface PatientProfile {
  id: string;
  name: string;
  email: string;
  role: 'patient';
  termsAccepted?: boolean;
  age?: number;
  gender?: string;
  existingConditions?: string[];
  emergencyContact?: string;
}

export type User = DoctorProfile | PatientProfile;

export interface ConsultationRecord {
  id: string;
  patientId: string;
  patientName: string;
  patientAge?: number;
  patientGender?: string;
  doctorId: string;
  doctorName: string;
  doctorSpecialty: string;
  date: string;
  status: 'pending' | 'reviewed' | 'followup';
  chiefComplaint: string;
  notes?: string;
  symptomCheckSnapshot?: SymptomCheck;
  doctorNotes?: string;
  prescriptions?: string;
  reviewedAt?: string;
}

export interface RegisterInput {
  role: UserRole;
  name: string;
  email: string;
  password: string;
  /** Confirms 18+ and acceptance of the Terms and Privacy Policy. */
  acceptTerms: boolean;
  // patient
  age?: number;
  gender?: string;
  existingConditions?: string[];
  emergencyContact?: string;
  // doctor
  specialty?: string;
  hospital?: string;
  licenseNumber?: string;
  experienceYears?: number;
  bio?: string;
}

interface AuthContextType {
  currentUser: User | null;
  isAuthenticated: boolean;
  /** True until the first "who am I" answer arrives. */
  isLoading: boolean;
  /** True for a doctor an operator has verified. */
  isApprovedDoctor: boolean;
  doctors: DoctorProfile[];
  consultations: ConsultationRecord[];
  login: (email: string, password: string) => Promise<User>;
  register: (data: RegisterInput) => Promise<User>;
  logout: () => Promise<void>;
  deleteAccount: (password: string) => Promise<void>;
  refreshConsultations: () => Promise<void>;
  requestConsultation: (
    doctorId: string,
    chiefComplaint: string,
    notes?: string,
    checkId?: string
  ) => Promise<ConsultationRecord>;
  reviewConsultation: (consultationId: string, doctorNotes: string, prescriptions?: string) => Promise<void>;
  getDoctorById: (id: string) => DoctorProfile | undefined;
  /** Called after the server recorded acceptance of the current terms. */
  markTermsAccepted: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [doctors, setDoctors] = useState<DoctorProfile[]>([]);
  const [consultations, setConsultations] = useState<ConsultationRecord[]>([]);

  const isApprovedDoctor = currentUser?.role === 'doctor' && currentUser.status === 'approved';

  useEffect(() => {
    api<{ user: User | null }>('/api/auth/me')
      .then(({ user }) => setCurrentUser(user))
      .catch(() => setCurrentUser(null))
      .finally(() => setIsLoading(false));

    api<DoctorProfile[]>('/api/doctors')
      .then(setDoctors)
      .catch(() => setDoctors([]));
  }, []);

  const refreshConsultations = useCallback(async () => {
    if (!currentUser || (currentUser.role === 'doctor' && currentUser.status !== 'approved')) {
      setConsultations([]);
      return;
    }
    const list = await api<ConsultationRecord[]>('/api/consultations');
    setConsultations(list);
  }, [currentUser]);

  useEffect(() => {
    refreshConsultations().catch(() => setConsultations([]));
  }, [refreshConsultations]);

  const login = async (email: string, password: string): Promise<User> => {
    const { user } = await api<{ user: User }>('/api/auth/login', { method: 'POST', body: { email, password } });
    setCurrentUser(user);
    return user;
  };

  const register = async (data: RegisterInput): Promise<User> => {
    const { user } = await api<{ user: User }>('/api/auth/register', { method: 'POST', body: data });
    setCurrentUser(user);
    return user;
  };

  const clearLocalState = () => {
    setCurrentUser(null);
    setConsultations([]);
    // Nothing personal is kept in this browser after signing out.
    try {
      sessionStorage.clear();
    } catch {
      /* storage unavailable */
    }
  };

  const logout = async () => {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    clearLocalState();
  };

  const deleteAccount = async (password: string) => {
    await api('/api/account', { method: 'DELETE', body: { password } });
    clearLocalState();
  };

  const requestConsultation = async (
    doctorId: string,
    chiefComplaint: string,
    notes?: string,
    checkId?: string
  ): Promise<ConsultationRecord> => {
    // Reaching here means the patient ticked "share with this doctor".
    const created = await api<ConsultationRecord>('/api/consultations', {
      method: 'POST',
      body: { doctorId, chiefComplaint, notes, checkId, shareConsent: true },
    });
    setConsultations((prev) => [created, ...prev]);
    return created;
  };

  const reviewConsultation = async (consultationId: string, doctorNotes: string, prescriptions?: string) => {
    const updated = await api<ConsultationRecord>(
      `/api/consultations/${encodeURIComponent(consultationId)}/review`,
      { method: 'PATCH', body: { doctorNotes, prescriptions } }
    );
    setConsultations((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  };

  const getDoctorById = (id: string) => doctors.find((d) => d.id === id);

  const markTermsAccepted = () =>
    setCurrentUser((u) => (u && !u.termsAccepted ? { ...u, termsAccepted: true } : u));

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isAuthenticated: !!currentUser,
        isLoading,
        isApprovedDoctor,
        doctors,
        consultations,
        login,
        register,
        logout,
        deleteAccount,
        refreshConsultations,
        requestConsultation,
        reviewConsultation,
        getDoctorById,
        markTermsAccepted,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
