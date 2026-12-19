// API utility functions for Kindy Student portal
import type {
  AdminRefund,
  CalendarEvent,
  CalendarEventInput,
  FacilityInfo,
  HarianDay,
  HarianIndexEntry,
  PsychAssessment,
  PsychAssessmentDetail,
  PsychAssessmentInput,
  PsychAssignment,
  PsychAppointment,
  PsychAvailability,
  PsychPublicOverview,
  PsychResult,
  PsychStatus,
  StudentDocument,
  Psychologist,
  StudentAttendance,
  StudentInvoices,
} from './types';

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL

export interface ApiResponse<T = any> {
  status: 'success' | 'error';
  data?: T;
  message?: string;
  meta?: {
    totalCount?: number;
  };
}

export class ApiError extends Error {
  constructor(public message: string, public status?: number) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiCall<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const url = `${API_BASE}${endpoint}`;
  
  const defaultOptions: RequestInit = {
    credentials: 'include', // Include cookies for JWT
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  };

  try {
    const response = await fetch(url, defaultOptions);
    
    // Check if response is ok (status 200-299)
    if (!response.ok) {
      // Try to parse error message from response
      let errorMessage = 'Network error occurred';
      try {
        const errorData = await response.json();
        if (errorData && errorData.message) {
          errorMessage = errorData.message;
        }
      } catch {
        // If JSON parse fails, use generic message
        errorMessage = `Server error: ${response.status}`;
      }
      throw new ApiError(errorMessage, response.status);
    }

    // Try to parse JSON response
    let data: ApiResponse<T>;
    try {
      data = await response.json();
    } catch (parseError) {
      // If JSON parsing fails but response was ok, treat as success
      console.warn('Response was successful but JSON parsing failed:', parseError);
      return {
        status: 'success',
        message: 'Operation completed successfully'
      };
    }
    
    if (data.status === 'error') {
      throw new ApiError(data.message || 'An error occurred', response.status);
    }
    
    return data;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    // Handle network errors or other unexpected errors
    if (error instanceof TypeError && error.message.includes('fetch')) {
      throw new ApiError('Network connection error. Please check your internet connection.');
    }
    throw new ApiError('An unexpected error occurred. Please try again.');
  }
}

// Kindy Student API endpoints
export const kindyStudentApi = {
  // Authentication
  login: (key: string) => 
    apiCall('/kindy/student/stamp', {
      method: 'POST',
      body: JSON.stringify({ key }),
    }),

  // Profile endpoints
  getProfile: () => apiCall('/kindy/student/me'),
  getStats: () => apiCall('/kindy/student/me/stat'),
  setFinancialInfo: (ent: string, num: string, name: string) =>
    apiCall('/kindy/student/me/fin', {
      method: 'PATCH',
      body: JSON.stringify({ ent, num, name }),
    }),
  setGuardianInfo: (data: {
    guardianName: string;
    phone: string;
    email?: string | null;
  }) =>
    apiCall<{
      guardianName: string;
      phone: string;
      email: string | null;
    }>('/kindy/student/me/guardian', {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  changeLanguage: (lang: 'EN' | 'ID') =>
    apiCall('/kindy/student/me/lang', {
      method: 'PATCH',
      body: JSON.stringify({ lang }),
    }),
  confirmPayment: (formData: FormData) =>
    apiCall('/kindy/student/me/confirm', {
      method: 'POST',
      body: formData,
      headers: {}, // Remove Content-Type for FormData
    }),

  // Saving endpoints
  getSavings: () => apiCall('/kindy/student/saving'),
  withdrawSaving: (amount: number) =>
    apiCall('/kindy/student/saving/withdraw', {
      method: 'POST',
      body: JSON.stringify({ amount }),
    }),

  // Invoice endpoints
  getInvoices: () => apiCall('/kindy/student/invoice'),

  // Infaq endpoints
  getInfaq: () => apiCall('/kindy/student/infaq'),

  // Payment endpoints
  getPayments: () => apiCall('/kindy/student/payment'),

  // Laporan Harian (daily report) endpoints
  /** Index of days that have a report, newest first. */
  getHarianIndex: () => apiCall<HarianIndexEntry[]>('/kindy/student/harian'),
  /** One day's reports. `date` is `YYYY-MM-DD`. */
  getHarianDay: (date: string) =>
    apiCall<HarianDay>(`/kindy/student/harian?date=${encodeURIComponent(date)}`),

  // Kalender akademik: the current academic year's events, earliest first.
  getCalendar: () => apiCall<CalendarEvent[]>('/kindy/student/calendar'),
  // Absensi (attendance): every registered day, oldest first, for the calendar.
  getAttendance: () => apiCall<StudentAttendance[]>('/kindy/student/attendance'),

  // Dokumen: the child's files (psychologist's report, health check, ...), newest first.
  getDocuments: () => apiCall<StudentDocument[]>('/kindy/student/documents'),
  /** Plain link target for a document's `file`: the API checks the cookie, then redirects. */
  documentFileUrl: (doc: StudentDocument) => `${API_BASE}${doc.file}`,

  // Asesmen psikologi / meeting konsultasi
  getPsychStatus: () => apiCall<PsychStatus | null>('/kindy/student/psych'),
  getPsychResult: () =>
    apiCall<PsychResult | null>('/kindy/student/psych/result'),
  /** Plain link target: the API checks the cookie, then redirects to the PDF. */
  psychResultFileUrl: `${API_BASE}/kindy/student/psych/result/file`,
  bookPsych: (data: { startAt: string }) =>
    apiCall<PsychAppointment>('/kindy/student/psych', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  reschedulePsych: (data: { startAt: string }) =>
    apiCall<PsychAppointment>('/kindy/student/psych', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  cancelPsych: () =>
    apiCall<PsychAppointment>('/kindy/student/psych', { method: 'DELETE' }),
};

// Kindy Admin API endpoints
export const kindyAdminApi = {
  // Authentication
  login: (key: string) => 
    apiCall('/kindy/admin/login', {
      method: 'POST',
      body: JSON.stringify({ key }),
    }),

  // Student endpoints
  getAllStudents: () => apiCall('/kindy/admin/student'),

  // Student Saving endpoints
  getAllSavings: () => apiCall('/kindy/admin/student/saving'),

  // Student Infaq endpoints
  getAllInfaq: () => apiCall('/kindy/admin/student/infaq'),

  // Student Outstanding endpoints
  getAllOutstanding: () => apiCall('/kindy/admin/student/outstanding'),

  // Check endpoint access (for authorization)
  checkEndpointAccess: async (endpoint: string): Promise<boolean> => {
    try {
      const url = `${API_BASE}${endpoint}`;
      const response = await fetch(url, {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      
      // If response is ok (200-299), user has access
      if (response.ok) {
        return true;
      }
      
      // If 401/403, user doesn't have access (silently return false)
      if (response.status === 401 || response.status === 403) {
        return false;
      }
      
      // For other errors, assume no access
      return false;
    } catch (error) {
      // Network errors or other issues - assume no access
      return false;
    }
  },

  // WhatsApp Task endpoints (Stamp)
  getWhatsAppTasks: () => apiCall('/kindy/admin/wa'),

  // Invoice endpoints
  getInvoices: () => apiCall('/kindy/admin/invoice'),
  addInvoice: (data: {
    studentId: string;
    name: string;
    amount: number;
    discount: number;
    startDate: string;
    dueDate: string;
  }) =>
    apiCall('/kindy/admin/invoice', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateInvoice: (id: string, data: {
    name: string;
    amount: number;
    discount: number;
    startDate: string;
    dueDate: string;
  }) =>
    apiCall(`/kindy/admin/invoice/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteInvoice: (id: string) =>
    apiCall(`/kindy/admin/invoice/${id}`, {
      method: 'DELETE',
    }),

  // Payment endpoints
  getPayments: () => apiCall('/kindy/admin/payment'),
  getStudentSavingBalance: (studentId: string) =>
    apiCall<{ availableSaving: number }>(`/kindy/admin/student/saving/${studentId}`),

  addPayment: (data: {
    studentId: string;
    amount: number;
    date: string;
    reference: string;
    invoiceIds?: string[];
    isSaving?: boolean;
  }) =>
    apiCall('/kindy/admin/payment', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updatePayment: (id: string, data: {
    amount: number;
    date: string;
    reference: string;
    invoiceIds?: string[];
  }) =>
    apiCall(`/kindy/admin/payment/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deletePayment: (id: string) =>
    apiCall(`/kindy/admin/payment/${id}`, {
      method: 'DELETE',
    }),

  // Get unpaid invoices for a student
  getStudentUnpaidInvoices: (studentId: string) => 
    apiCall(`/kindy/admin/invoice/student/${studentId}`),
  // Every bill of a student with what is paid on it, for the refund form
  getStudentInvoices: (studentId: string) =>
    apiCall<StudentInvoices>(`/kindy/admin/invoice/student/${studentId}/all`),

  // Refund endpoints — a refund replaces bills with the school's share
  getRefunds: () => apiCall<AdminRefund[]>('/kindy/admin/refund'),
  addRefund: (data: {
    studentId: string;
    sourceIds: string[];
    share: number;
    description: string | null;
    dueDate: string;
  }) =>
    apiCall('/kindy/admin/refund', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateRefund: (id: string, data: {
    sourceIds: string[];
    share: number;
    description: string | null;
    dueDate: string;
  }) =>
    apiCall(`/kindy/admin/refund/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteRefund: (id: string) =>
    apiCall(`/kindy/admin/refund/${id}`, {
      method: 'DELETE',
    }),
  // Kalender akademik
  getCalendarEvents: () => apiCall<CalendarEvent[]>('/kindy/admin/calendar'),
  addCalendarEvent: (data: CalendarEventInput) =>
    apiCall<CalendarEvent>('/kindy/admin/calendar', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateCalendarEvent: (id: string, data: CalendarEventInput) =>
    apiCall<CalendarEvent>(`/kindy/admin/calendar/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteCalendarEvent: (id: string) =>
    apiCall(`/kindy/admin/calendar/${id}`, {
      method: 'DELETE',
    }),

  /** The school paying the refund back; `amount` is positive. */
  transferRefund: (id: string, data: { amount: number; date: string; reference: string }) =>
    apiCall(`/kindy/admin/refund/${id}/transfer`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Setor endpoints
  getSetor: () => apiCall('/kindy/admin/setor'),
  getDeltaSetor: () => apiCall('/kindy/admin/setor/delta'),
  addSetor: (data: {
    amount: number;
    type: 'bank' | 'amil';
  }) =>
    apiCall('/kindy/admin/setor', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  // Asesmen psikologi
  getPsychAssessments: () =>
    apiCall<PsychAssessment[]>('/kindy/admin/psych/assessments'),
  getPsychAssessment: (id: string) =>
    apiCall<PsychAssessmentDetail>(`/kindy/admin/psych/assessments/${id}`),
  addPsychAssessment: (data: PsychAssessmentInput) =>
    apiCall<PsychAssessment>('/kindy/admin/psych/assessments', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updatePsychAssessment: (id: string, data: PsychAssessmentInput) =>
    apiCall<PsychAssessment>(`/kindy/admin/psych/assessments/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  regeneratePsychToken: (id: string) =>
    apiCall<PsychAssessment>(`/kindy/admin/psych/assessments/${id}/token`, {
      method: 'POST',
    }),
  deletePsychAssessment: (id: string) =>
    apiCall(`/kindy/admin/psych/assessments/${id}`, { method: 'DELETE' }),
  addPsychologist: (data: { assessmentId: string; name: string }) =>
    apiCall<Psychologist>('/kindy/admin/psych/psychologists', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updatePsychologist: (id: string, data: { name: string }) =>
    apiCall<Psychologist>(`/kindy/admin/psych/psychologists/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deletePsychologist: (id: string) =>
    apiCall(`/kindy/admin/psych/psychologists/${id}`, { method: 'DELETE' }),
  setPsychAssignments: (data: {
    assessmentId: string;
    psychologistId: string;
    studentNames: string[];
  }) =>
    apiCall<PsychAssignment[]>('/kindy/admin/psych/assignments', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  addPsychAvailability: (data: {
    assessmentId: string;
    psychologistId: string;
    startAt: string;
    endAt: string;
  }) =>
    apiCall<PsychAvailability>('/kindy/admin/psych/availabilities', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updatePsychAvailability: (
    id: string,
    data: { startAt: string; endAt: string },
  ) =>
    apiCall<PsychAvailability>(`/kindy/admin/psych/availabilities/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deletePsychAvailability: (id: string) =>
    apiCall(`/kindy/admin/psych/availabilities/${id}`, { method: 'DELETE' }),
  getPsychAppointments: (assessmentId?: string) =>
    apiCall<PsychAppointment[]>(
      assessmentId
        ? `/kindy/admin/psych/appointments?assessmentId=${encodeURIComponent(assessmentId)}`
        : '/kindy/admin/psych/appointments',
    ),
};

/** Public psychologist schedule page (shared token, no cookie auth). */
export const psychPublicApi = {
  getOverview: (token: string) =>
    apiCall<PsychPublicOverview>(`/kindy/psych/public/${encodeURIComponent(token)}`),
  setEmail: (token: string, data: { psychologistId: string; email: string | null }) =>
    apiCall<Psychologist>(`/kindy/psych/public/${encodeURIComponent(token)}/psychologist`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  setAssignments: (
    token: string,
    data: { psychologistId: string; studentNames: string[] },
  ) =>
    apiCall<PsychAssignment[]>(
      `/kindy/psych/public/${encodeURIComponent(token)}/assignments`,
      { method: 'PUT', body: JSON.stringify(data) },
    ),
  addAvailability: (
    token: string,
    data: { psychologistId: string; startAt: string; endAt: string },
  ) =>
    apiCall<PsychAvailability>(
      `/kindy/psych/public/${encodeURIComponent(token)}/availabilities`,
      { method: 'POST', body: JSON.stringify(data) },
    ),
  updateAvailability: (
    token: string,
    id: string,
    data: { startAt: string; endAt: string },
  ) =>
    apiCall<PsychAvailability>(
      `/kindy/psych/public/${encodeURIComponent(token)}/availabilities/${id}`,
      { method: 'PUT', body: JSON.stringify(data) },
    ),
  deleteAvailability: (token: string, id: string) =>
    apiCall(
      `/kindy/psych/public/${encodeURIComponent(token)}/availabilities/${id}`,
      { method: 'DELETE' },
    ),
};

// Org API endpoints
export const orgApi = {
  getFinancialInfo: () => apiCall('/org/fin'),
  getFacility: () => apiCall<FacilityInfo>('/org/facility'),
  ping: () => apiCall('/ping'),
};

export default kindyStudentApi;
