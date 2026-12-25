import axios, { AxiosError } from 'axios';
import { MerchProduct, MerchOrder, EventItem, PollItem, Competition, CommunityPost, FeedbackSubmission, ConsentPreferences, GuildOffer } from './types';
import { TimetableUnit } from './classSessions';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || '/api';
const LOGS_BASE_URL = API_BASE_URL.replace(/\/api\/?$/, '') || '/';

export const SESSION_EXPIRED_EVENT = 'mus:session-expired';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  withCredentials: true,
  timeout: 15000,
});

apiClient.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('musAuthToken');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ message?: string; error?: string }>) => {
    const isSessionRequest = Boolean(error.config?.headers?.Authorization) && !error.config?.url?.startsWith('/auth/');
    if (error.response?.status === 401 && isSessionRequest && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    const message =
      error.response?.data?.message ||
      error.response?.data?.error ||
      'The server is not responding. Please try again in a moment.';
    return Promise.reject(new Error(message));
  }
);

/* ============================================================
   AUTHENTICATION API
============================================================ */
export const authApi = {
  login: async (email: string, password?: string, role?: string) => {
    const response = await apiClient.post('/auth/login', { email, password, role });
    return response.data;
  },
  register: async (payload: {
    role: string;
    firstName: string;
    lastName: string;
    personalEmail: string;
    phone: string;
    password?: string;
    confirmPassword?: string;
  }) => {
    const response = await apiClient.post('/auth/register', payload);
    return response.data;
  },
  requestOtp: async (email: string) => {
    const response = await apiClient.post('/auth/request-otp', { email });
    return response.data;
  },
  verifyOtp: async (email: string, code: string) => {
    const response = await apiClient.post('/auth/verify-otp', { email, code });
    return response.data;
  },
  forgotPassword: async (email: string) => {
    const response = await apiClient.post('/auth/forgot-password', { email });
    return response.data;
  },
  resetPassword: async (payload: { email: string; code: string; newPassword: string }) => {
    const response = await apiClient.post('/auth/reset-password', payload);
    return response.data;
  },
};

/* ============================================================
   DASHBOARD & COMMUNITY API
============================================================ */
export const dashboardApi = {
  getFeed: async (params?: { newsLimit?: number; eventsLimit?: number; pollsLimit?: number }) => {
    const response = await apiClient.get('/dashboard', { params });
    return response.data;
  },
  getPosts: async (params?: { sort?: string; category?: string; status?: string }) => {
    const response = await apiClient.get('/community-posts', { params });
    return response.data;
  },
  createPost: async (payload: { title: string; description: string; category: string; tags?: string[]; image_url?: string }) => {
    const response = await apiClient.post('/community-posts', payload);
    return response.data;
  },
  setUpvote: async (postId: number, upvoted: boolean): Promise<{ upvotes: number; has_upvoted: boolean }> => {
    const response = await apiClient.request({
      url: `/community-posts/${postId}/upvote`,
      method: upvoted ? 'post' : 'delete',
    });
    return response.data;
  },
  deletePost: async (postId: number) => {
    const response = await apiClient.delete(`/community-posts/${postId}`);
    return response.data;
  },
  getPostComments: async (postId: number) => {
    const response = await apiClient.get(`/community-posts/${postId}/comments`);
    return response.data;
  },
  createPostComment: async (postId: number, payload: { content: string; parent_id?: number | null }) => {
    const response = await apiClient.post(`/community-posts/${postId}/comments`, payload);
    return response.data;
  },
  deletePostComment: async (postId: number, commentId: number) => {
    const response = await apiClient.delete(`/community-posts/${postId}/comments/${commentId}`);
    return response.data;
  },
  saveInterests: async (interests: string[]) => {
    const response = await apiClient.post('/reco/interests', { interests });
    return response.data;
  },
  getAiStatus: async (): Promise<boolean> => {
    const response = await apiClient.get('/reco/status');
    return Boolean(response.data?.online);
  },
};

/* ============================================================
   POLLS API
============================================================ */
export const pollsApi = {
  getAll: async (): Promise<PollItem[]> => {
    const response = await apiClient.get('/polls');
    return response.data?.polls ?? (Array.isArray(response.data) ? response.data : []);
  },
  vote: async (pollId: number, optionId: number) => {
    const response = await apiClient.post(`/polls/${pollId}/vote`, { optionId });
    return response.data;
  },
  retractVote: async (pollId: number) => {
    const response = await apiClient.delete(`/polls/${pollId}/vote`);
    return response.data;
  },
  createPoll: async (payload: { title: string; description: string; options: string[]; expiresAt?: string }) => {
    const response = await apiClient.post('/polls', payload);
    return response.data;
  },
  deletePoll: async (pollId: number) => {
    const response = await apiClient.delete(`/polls/${pollId}`);
    return response.data;
  },
};

/* ============================================================
   EVENTS & COMPETITIONS API
============================================================ */
export const eventsApi = {
  getAll: async (): Promise<EventItem[]> => {
    const response = await apiClient.get('/events');
    return response.data?.events ?? (Array.isArray(response.data) ? response.data : []);
  },
  createEvent: async (formData: FormData) => {
    const response = await apiClient.post('/events', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  deleteEvent: async (id: number) => {
    const response = await apiClient.delete(`/events/${id}`);
    return response.data;
  },
  setRsvp: async (id: number, going: boolean): Promise<{ is_going: boolean; rsvp_count: number }> => {
    const response = await apiClient.request({ url: `/events/${id}/rsvp`, method: going ? 'post' : 'delete' });
    return response.data;
  },
  getCompetitions: async (): Promise<Competition[]> => {
    const response = await apiClient.get('/competition');
    return response.data?.competitions ?? response.data;
  },
  createCompetition: async (payload: {
    hosts?: string[];
    title: string;
    reward: string;
    venue: string;
    maxParticipants: number;
    due?: string;
    description: string;
  }) => {
    const formData = new FormData();
    formData.append('data', JSON.stringify(payload));
    const response = await apiClient.post('/competition', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },
  deleteCompetition: async (id: number) => {
    const response = await apiClient.delete(`/competition/${id}`);
    return response.data;
  },
  registerCompetition: async (payload: { competitionId?: number; token?: string }) => {
    const response = await apiClient.post('/competition/register', payload);
    return response.data;
  },
};

/* ============================================================
   MERCHANDISE API
============================================================ */
export const merchApi = {
  getProducts: async (params?: { search?: string; category?: string; sort?: string }) => {
    const response = await apiClient.get('/merch/products', { params });
    return response.data?.products ?? response.data;
  },
  createOrder: async (orderData: {
    items: Array<{ productId: number; quantity: number; selectedSize?: string }>;
    deliveryDetails: { fullName: string; email: string; phone: string; address1: string; address2?: string };
  }): Promise<MerchOrder> => {
    const response = await apiClient.post('/merch/orders', orderData);
    return response.data.order;
  },
  getMyOrders: async () => {
    const response = await apiClient.get('/merch/orders/mine');
    return response.data?.orders ?? response.data;
  },
  getOrders: async () => {
    const response = await apiClient.get('/merch/orders');
    return response.data?.orders ?? response.data;
  },
  addProduct: async (productData: Partial<MerchProduct> & { stockQty: number }): Promise<MerchProduct> => {
    const response = await apiClient.post('/merch/products', productData);
    return response.data.product;
  },
  updateStock: async (productId: number, payload: { delta?: number; stockQty?: number }) => {
    const response = await apiClient.patch(`/merch/products/${productId}/stock`, payload);
    return response.data;
  },
  updateOrderStatus: async (
    orderId: number,
    status: 'ready_for_pickup' | 'fulfilled' | 'cancelled'
  ): Promise<MerchOrder> => {
    const response = await apiClient.patch(`/merch/orders/${orderId}`, { status });
    return response.data.order;
  },
};

/* ============================================================
   FEEDBACK API
============================================================ */
export const feedbackApi = {
  submit: async (submission: FeedbackSubmission) => {
    const response = await apiClient.post('/feedback', submission, { timeout: 60000 });
    return response.data;
  },
  getAll: async () => {
    const response = await apiClient.get('/feedback');
    return response.data?.submissions ?? response.data;
  },
  getModerationQueue: async (status?: string) => {
    const response = await apiClient.get('/feedback/moderation', {
      params: status ? { status } : {},
    });
    return response.data?.submissions ?? response.data;
  },
  updateFeedbackStatus: async (
    id: number,
    payload: { status: string; moderatorResponse?: string }
  ) => {
    const response = await apiClient.patch(`/feedback/${id}`, payload);
    return response.data;
  },
  deleteFeedback: async (id: number) => {
    const response = await apiClient.delete(`/feedback/${id}`);
    return response.data;
  },
};

/* ============================================================
   TIMETABLE & ATTENDANCE API
============================================================ */
export const timetableApi = {
  getClasses: async () => {
    const response = await apiClient.get('/timetable');
    return response.data?.classes ?? response.data;
  },
  getUnits: async (): Promise<TimetableUnit[]> => {
    const response = await apiClient.get('/timetable/units');
    return response.data.units;
  },
  setEnrolment: async (code: string, enrolled: boolean) => {
    const response = await apiClient.request({
      method: enrolled ? 'put' : 'delete',
      url: `/timetable/units/${encodeURIComponent(code)}/enrolment`,
    });
    return response.data;
  },
  openCheckIn: async (classId: number | string): Promise<{ checkInCode: string; checkInExpiresAt: string }> => {
    const response = await apiClient.post(`/timetable/${classId}/open-check-in`);
    return response.data;
  },
  checkIn: async (payload: { classId: number | string; checkInCode: string }) => {
    const response = await apiClient.post('/timetable/check-in', payload);
    return response.data;
  },
  getMyAttendance: async () => {
    const response = await apiClient.get('/timetable/my-attendance');
    return response.data?.attendance ?? response.data;
  },
};

export const qrLogsApi = {
  getLogs: async () => {
    const response = await apiClient.get('/users/attendance-logs');
    return response.data?.logs ?? response.data;
  },
};

export const passApi = {
  get: async (): Promise<{ token: string; expiresAt: string }> => {
    const response = await apiClient.get('/pass');
    return response.data;
  },
  verify: async (token: string): Promise<{ name: string; studentId: string | null; role: string }> => {
    const response = await apiClient.post('/pass/verify', { token });
    return response.data.holder;
  },
};

export const offersApi = {
  list: async (): Promise<GuildOffer[]> => {
    const response = await apiClient.get('/offers');
    return response.data.offers;
  },
  claim: async (offerId: string): Promise<GuildOffer> => {
    const response = await apiClient.post(`/offers/${offerId}/claim`);
    return response.data.offer;
  },
  cancel: async (offerId: string): Promise<GuildOffer[]> => {
    const response = await apiClient.delete(`/offers/${offerId}/claim`);
    return response.data.offers;
  },
  redeem: async (code: string): Promise<{ offer: { name: string; discount: string }; student: { name: string; studentId: string | null } }> => {
    const response = await apiClient.post('/offers/redeem', { code });
    return response.data;
  },
};

/* ============================================================
   USER PROFILE API
============================================================ */
export const usersApi = {
  getProfile: async () => {
    const response = await apiClient.get('/users/me');
    return response.data;
  },
  updateProfile: async (userId: number | string, data: { firstName?: string; lastName?: string; phone?: string; personalEmail?: string }) => {
    const response = await apiClient.patch(`/users/${userId}`, data);
    return response.data;
  },
};

/* ============================================================
   ADMIN & STAFF API
============================================================ */
export const adminApi = {
  getUsers: async () => {
    const response = await apiClient.get('/users');
    return response.data;
  },
  createUser: async (userData: {
    firstName: string;
    lastName: string;
    email: string;
    role: string;
    phone?: string;
    password?: string;
  }) => {
    const response = await apiClient.post('/users', userData);
    return response.data;
  },
  updateUserRole: async (userId: number | string, role: string) => {
    const response = await apiClient.patch(`/users/${userId}/role`, { role });
    return response.data;
  },
  getPollsAnalysis: async () => {
    const response = await apiClient.get('/analysis/polls');
    return response.data;
  },
  getStudentsAnalysis: async () => {
    const response = await apiClient.get('/analysis/students');
    return response.data;
  },
  getStatsAnalysis: async () => {
    const response = await apiClient.get('/analysis/stats');
    return response.data;
  },
  getAuditLogs: async (params?: { filter?: string }): Promise<string> => {
    const response = await apiClient.get('/logs', { baseURL: LOGS_BASE_URL, params, responseType: 'text' });
    return response.data;
  },
  getPreviousDayLogs: async (): Promise<string> => {
    const response = await apiClient.get('/logs/previous-day', { baseURL: LOGS_BASE_URL, responseType: 'text' });
    return response.data;
  },
  updatePostStatus: async (postId: number, status: 'publish' | 'flagged' | 'rejected') => {
    const response = await apiClient.patch(`/community-posts/${postId}/status`, { status });
    return response.data;
  },
  resetSandbox: async () => {
    const response = await apiClient.post('/users/reset-sandbox');
    return response.data;
  },
};

/* ============================================================
   REWARDS & ENGAGEMENT API
============================================================ */
export const rewardsApi = {
  claim: async (token: string) => {
    const response = await apiClient.post('/reward/claim', { token });
    return response.data;
  },
  getPoints: async (userId: number | string): Promise<number> => {
    const response = await apiClient.get(`/reward/points/${userId}`);
    return response.data?.points ?? 0;
  },
};

/* ============================================================
   CAMPUS CALENDAR API
============================================================ */
export const calendarApi = {
  create: async (payload: { title: string; date: string; time?: string; category?: string }) => {
    const response = await apiClient.post('/calendar', payload);
    return response.data;
  },
  update: async (id: number, payload: { title?: string; date?: string; time?: string | null; category?: string }) => {
    const response = await apiClient.put(`/calendar/${id}`, payload);
    return response.data;
  },
  delete: async (id: number) => {
    const response = await apiClient.delete(`/calendar/${id}`);
    return response.data;
  },
};

/* ============================================================
   STUDY PODS RESERVATION API
============================================================ */
export const studyPodsApi = {
  getPods: async (params?: { date?: string; building?: string }) => {
    const response = await apiClient.get('/study-pods', { params });
    return response.data;
  },
  getMyReservations: async () => {
    const response = await apiClient.get('/study-pods/my-reservations');
    return response.data;
  },
  reservePod: async (payload: {
    podId: string;
    date: string;
    timeSlot: string;
  }) => {
    const response = await apiClient.post('/study-pods/reserve', payload);
    return response.data;
  },
  cancelReservation: async (id: number) => {
    const response = await apiClient.delete(`/study-pods/reserve/${id}`);
    return response.data;
  },
};

/* ============================================================
   CONSENT & PRIVACY PREFERENCES API
============================================================ */
export const consentApi = {
  get: async (): Promise<{ success: boolean; preferences: ConsentPreferences }> => {
    const response = await apiClient.get('/consent');
    return response.data;
  },
  save: async (preferences: ConsentPreferences): Promise<{ success: boolean; preferences: ConsentPreferences }> => {
    const response = await apiClient.post('/consent', { preferences });
    return response.data;
  },
};


