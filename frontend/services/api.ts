import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

// Backend URL - .env takes priority (dev/preview), then app.json extra (production builds)
const API_BASE_URL = process.env.EXPO_PUBLIC_BACKEND_URL || 
                     Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL || 
                     'http://localhost:8001';

console.log('API_BASE_URL configured as:', API_BASE_URL);

class ApiService {
  constructor() {
    this.api = axios.create({
      baseURL: `${API_BASE_URL}/api`,
      timeout: 30000,  // 30 seconds - increased timeout for reports
      headers: {
        'Content-Type': 'application/json',
      },
    });

    // Add request interceptor to include auth token
    this.api.interceptors.request.use(
      async (config) => {
        const token = await AsyncStorage.getItem('authToken');
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => {
        return Promise.reject(error);
      }
    );

    // Add response interceptor for error handling
    this.api.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response?.status === 401) {
          // Token expired, invalid, or account deactivated
          AsyncStorage.removeItem('authToken');
          AsyncStorage.removeItem('user');
          const hadToken = !!error.config?.headers?.Authorization;
          const isLogin = (error.config?.url || '').includes('/auth/login');
          if (hadToken && !isLogin && this.onUnauthorized) {
            this.onUnauthorized(error.response?.data?.detail);
          }
        }
        return Promise.reject(error);
      }
    );
  }

  private onUnauthorized?: (message?: string) => void;

  setUnauthorizedHandler(handler: (message?: string) => void) {
    this.onUnauthorized = handler;
  }

  // Debug method to get the base URL being used
  getBaseURL() {
    return API_BASE_URL;
  }

  // Method to get full configuration info for debugging
  getDebugInfo() {
    return {
      API_BASE_URL,
      'Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL': Constants.expoConfig?.extra?.EXPO_PUBLIC_BACKEND_URL,
      'process.env.EXPO_PUBLIC_BACKEND_URL': process.env.EXPO_PUBLIC_BACKEND_URL,
      'axios.baseURL': this.api.defaults.baseURL,
    };
  }

  // Auth APIs
  async register(userData: any) {
    const response = await this.api.post('/auth/register', userData);
    return response.data;
  }

  async login(username: string, password: string) {
    const response = await this.api.post('/auth/login', { username, password });
    return response.data;
  }

  async getCurrentUser() {
    const response = await this.api.get('/auth/me');
    return response.data;
  }

  // Password Reset APIs
  async requestPasswordReset(identifier: string) {
    const response = await this.api.post('/auth/request-password-reset', { identifier });
    return response.data;
  }

  async verifyOTP(identifier: string, otp: string) {
    const response = await this.api.post('/auth/verify-otp', { identifier, otp });
    return response.data;
  }

  async resetPassword(reset_token: string, new_password: string) {
    const response = await this.api.post('/auth/reset-password', { reset_token, new_password });
    return response.data;
  }

  // App Version API
  async getLatestAppVersion() {
    const response = await this.api.get('/app-version/latest');
    return response.data;
  }

  // Delivery Date API (Public - for checkout page)
  async getExpectedDeliveryDate() {
    const response = await this.api.get('/delivery-date');
    return response.data;
  }

  // Admin App Version Settings
  async getAppVersionSettings() {
    const response = await this.api.get('/admin/settings/app-version');
    return response.data;
  }

  async updateAppVersionSettings(settings: {
    latest_version: string;
    latest_version_code: number;
    release_date: string;
    update_message: string;
    force_update_enabled: boolean;
    minimum_supported_version: string;
    minimum_supported_version_code: number;
  }) {
    const params = new URLSearchParams({
      latest_version: settings.latest_version,
      latest_version_code: settings.latest_version_code.toString(),
      release_date: settings.release_date,
      update_message: settings.update_message,
      force_update_enabled: settings.force_update_enabled.toString(),
      minimum_supported_version: settings.minimum_supported_version,
      minimum_supported_version_code: settings.minimum_supported_version_code.toString(),
    });
    const response = await this.api.put(`/admin/settings/app-version?${params.toString()}`);
    return response.data;
  }


  // Product APIs
  async getProducts(category?: string, isAvailable?: boolean, includeAdmin: boolean = false) {
    const params: any = {};
    if (category) params.category = category;
    if (isAvailable !== undefined) params.is_available = isAvailable;
    if (includeAdmin) params.include_admin = 'true';
    const response = await this.api.get('/products', { params });
    return response.data;
  }

  async getProduct(productId: string) {
    const response = await this.api.get(`/products/${productId}`);
    return response.data;
  }

  async createProduct(productData: any) {
    const response = await this.api.post('/products', productData);
    return response.data;
  }

  async updateProduct(productId: string, productData: any) {
    const response = await this.api.put(`/products/${productId}`, productData);
    return response.data;
  }

  async deleteProduct(productId: string) {
    const response = await this.api.delete(`/products/${productId}`);
    return response.data;
  }

  // Favorites APIs
  async addToFavorites(productId: string) {
    const response = await this.api.post(`/favorites/add/${productId}`);
    return response.data;
  }

  async removeFromFavorites(productId: string) {
    const response = await this.api.delete(`/favorites/remove/${productId}`);
    return response.data;
  }

  async getFavorites() {
    const response = await this.api.get('/favorites');
    return response.data;
  }

  // User Approval APIs
  async getPendingUsers() {
    const response = await this.api.get('/admin/pending-users');
    return response.data;
  }

  async approveUser(userId: string) {
    const response = await this.api.put(`/admin/users/${userId}/approve`);
    return response.data;
  }

  async rejectUser(userId: string) {
    const response = await this.api.put(`/admin/users/${userId}/reject`);
    return response.data;
  }

  async toggleUserActiveStatus(userId: string) {
    const response = await this.api.put(`/admin/users/${userId}/toggle-active`);
    return response.data;
  }

  // Category APIs
  async getCategories(categoryType?: string) {
    const params: any = {};
    if (categoryType) params.category_type = categoryType;
    const response = await this.api.get('/categories', { params });
    return response.data;
  }

  async getProductCategories() {
    return this.getCategories('product_category');
  }

  async getDoughTypes() {
    const response = await this.api.get('/dough-types');
    return response.data;
  }

  async createCategory(data: { name: string; display_order: number; description?: string; is_admin_only?: boolean; category_type?: string }) {
    const response = await this.api.post('/admin/categories', data);
    return response.data;
  }

  async updateCategory(id: string, data: { name?: string; display_order?: number; description?: string; is_admin_only?: boolean; category_type?: string }) {
    const response = await this.api.put(`/admin/categories/${id}`, data);
    return response.data;
  }

  async deleteCategory(id: string) {
    const response = await this.api.delete(`/admin/categories/${id}`);
    return response.data;
  }

  // Wallet APIs
  async getWallet() {
    const response = await this.api.get('/wallet');
    return response.data;
  }

  async addWalletBalanceByAdmin(userId: string, amount: number) {
    const response = await this.api.post(`/admin/users/${userId}/add-wallet-balance`, null, {
      params: { amount }
    });
    return response.data;
  }

  // Payment APIs
  async createPaymentOrder(data: { amount: number; transaction_type: string; notes?: any } | number, transactionType?: string, notes?: any) {
    // Support both old signature (amount, type, notes) and new signature (object)
    let payload;
    if (typeof data === 'object') {
      payload = data;
    } else {
      payload = {
        amount: data,
        transaction_type: transactionType!,
        notes,
      };
    }
    const response = await this.api.post('/payments/create-order', payload);
    return response.data;
  }

  async verifyPayment(data: any) {
    const response = await this.api.post('/payments/verify', {
      razorpay_order_id: data.razorpay_order_id,
      razorpay_payment_id: data.razorpay_payment_id,
      razorpay_signature: data.razorpay_signature,
    });
    return response.data;
  }

  // Order APIs
  async createOrder(orderData: any) {
    const response = await this.api.post('/orders', orderData);
    return response.data;
  }

  async getOrders(deliveryDate?: string) {
    const params: any = {};
    if (deliveryDate) params.delivery_date = deliveryDate;
    const response = await this.api.get('/orders', { params });
    return response.data;
  }

  async getOrder(orderId: string) {
    const response = await this.api.get(`/orders/${orderId}`);
    return response.data;
  }

  async updateOrder(orderId: string, orderData: any) {
    const response = await this.api.put(`/orders/${orderId}`, orderData);
    return response.data;
  }

  // Transaction APIs
  async getTransactions() {
    const response = await this.api.get('/transactions');
    return response.data;
  }

  async getTransactionStatus(transactionId: string) {
    const response = await this.api.get(`/transactions/${transactionId}`);
    return response.data;
  }

  // Admin APIs
  async getAllUsers() {
    const response = await this.api.get('/admin/users');
    return response.data;
  }

  async createUserByAdmin(userData: any) {
    const response = await this.api.post('/admin/users', userData);
    return response.data;
  }

  async updateUserByAdmin(userId: string, userData: any) {
    const response = await this.api.put(`/admin/users/${userId}`, userData);
    return response.data;
  }

  async deleteUserByAdmin(userId: string) {
    const response = await this.api.delete(`/admin/users/${userId}`);
    return response.data;
  }

  async bulkDeleteUsers(userIds: string[]) {
    const response = await this.api.post('/admin/users/bulk-delete', userIds);
    return response.data;
  }

  // Order Agent Management
  async createOrderAgent(ownerId: string, agentData: any) {
    const response = await this.api.post(`/admin/create-order-agent?owner_id=${ownerId}`, agentData);
    return response.data;
  }

  async getLinkedAgent(ownerId: string) {
    const response = await this.api.get(`/admin/get-linked-agent/${ownerId}`);
    return response.data;
  }

  async unlinkOrderAgent(agentId: string) {
    const response = await this.api.delete(`/admin/unlink-order-agent/${agentId}`);
    return response.data;
  }

  async adminPlaceOrder(orderData: any) {
    const response = await this.api.post('/admin/place-order', orderData);
    return response.data;
  }

  async adminRecordPayment(paymentData: { customer_id: string; amount: number; notes?: string }) {
    const response = await this.api.post('/admin/record-payment', paymentData);
    return response.data;
  }

  async getCustomerBalance(customerId: string) {
    const response = await this.api.get(`/admin/customer-balance/${customerId}`);
    return response.data;
  }


  async getAdminStats() {
    const response = await this.api.get('/admin/stats');
    return response.data;
  }

  async getDailyRevenue() {
    const response = await this.api.get('/admin/revenue/daily');
    return response.data;
  }

  // Delivery Notes Management (Admin)
  async getDeliveryNotes() {
    const response = await this.api.get('/admin/delivery-notes');
    return response.data;
  }

  async updateDeliveryNotes(enabled: boolean, message: string) {
    const response = await this.api.post('/admin/delivery-notes', { enabled, message });
    return response.data;
  }

  // Delivery Notes (Customer)
  async getCustomerDeliveryNotes() {
    const response = await this.api.get('/delivery-notes');
    return response.data;
  }

  // Reports
  async getDailyItemsReport(date?: string, doughTypeId?: string) {
    const params: any = {};
    if (date) params.date = date;
    if (doughTypeId) params.dough_type_id = doughTypeId;
    const response = await this.api.get('/admin/reports/daily-items', { params });
    return response.data;
  }

  async getPreparationListReport(date?: string, doughTypeId?: string) {
    const params: any = {};
    if (date) params.date = date;
    if (doughTypeId) params.dough_type_id = doughTypeId;
    const response = await this.api.get('/admin/reports/preparation-list', { params });
    return response.data;
  }

  // Delivery Charge Settings
  async getDeliveryCharge() {
    const response = await this.api.get('/settings/delivery-charge');
    return response.data;
  }

  async getDeliveryChargeAdmin() {
    const response = await this.api.get('/admin/settings/delivery-charge');
    return response.data;
  }

  async updateDeliveryCharge(deliveryCharge: number, option: string = 'DC1') {
    const response = await this.api.put(`/admin/settings/delivery-charge?delivery_charge=${deliveryCharge}&option=${option}`);
    return response.data;
  }

  // Order Confirmation Messages
  async getOrderConfirmationMessages() {
    const response = await this.api.get('/admin/settings/order-messages');
    return response.data;
  }

  async updateOrderConfirmationMessages(paidOrderMessage: string, payLaterMessage: string) {
    const response = await this.api.put(`/admin/settings/order-messages?paid_order_message=${encodeURIComponent(paidOrderMessage)}&pay_later_message=${encodeURIComponent(payLaterMessage)}`);
    return response.data;
  }

  // Pay Later Settings
  async getUserPayLaterSettings(userId: string) {
    const response = await this.api.get(`/admin/users/${userId}/pay-later`);
    return response.data;
  }

  async updateUserPayLaterSettings(userId: string, enabled: boolean, maxLimit: number) {
    const response = await this.api.put(`/admin/users/${userId}/pay-later?pay_later_enabled=${enabled}&pay_later_max_limit=${maxLimit}`);
    return response.data;
  }

  // Discount Management
  async getAllDiscounts() {
    const response = await this.api.get('/admin/discounts');
    return response.data;
  }

  async getCustomerDiscount(customerId: string) {
    const response = await this.api.get(`/admin/discounts/customer/${customerId}`);
    return response.data;
  }

  async createDiscount(discountData: any) {
    const response = await this.api.post('/admin/discounts', discountData);
    return response.data;
  }

  async updateDiscount(discountId: string, discountData: any) {
    const response = await this.api.put(`/admin/discounts/${discountId}`, discountData);
    return response.data;
  }

  async deleteDiscount(discountId: string) {
    const response = await this.api.delete(`/admin/discounts/${discountId}`);
    return response.data;
  }

  // Standing Orders Management
  async createStandingOrder(standingOrderData: any) {
    const response = await this.api.post('/admin/standing-orders', standingOrderData);
    return response.data;
  }

  async getStandingOrders(status?: string) {
    const params = status ? { status } : {};
    const response = await this.api.get('/admin/standing-orders', { params });
    return response.data;
  }

  async getStandingOrder(standingOrderId: string) {
    const response = await this.api.get(`/admin/standing-orders/${standingOrderId}`);
    return response.data;
  }

  async getGeneratedOrders(standingOrderId: string) {
    const response = await this.api.get(`/admin/standing-orders/${standingOrderId}/generated-orders`);
    return response.data;
  }

  async updateStandingOrder(standingOrderId: string, standingOrderData: any) {
    const response = await this.api.put(`/admin/standing-orders/${standingOrderId}`, standingOrderData);
    return response.data;
  }

  async deleteStandingOrder(standingOrderId: string) {
    const response = await this.api.delete(`/admin/standing-orders/${standingOrderId}`);
    return response.data;
  }

  async regenerateStandingOrderOrders(standingOrderId: string, daysAhead: number = 10) {
    const response = await this.api.post(`/admin/standing-orders/${standingOrderId}/regenerate?days_ahead=${daysAhead}`);
    return response.data;
  }

  async regenerateAllStandingOrders(daysAhead: number = 10) {
    const response = await this.api.post(`/admin/standing-orders/regenerate-all?days_ahead=${daysAhead}`);
    return response.data;
  }

  async duplicateStandingOrder(standingOrderId: string, customerId?: string) {
    const body = customerId ? { customer_id: customerId } : {};
    const response = await this.api.post(`/admin/standing-orders/${standingOrderId}/duplicate`, body);
    return response.data;
  }

  async deleteStandingOrderOccurrence(standingOrderId: string, orderId: string) {
    const response = await this.api.delete(`/admin/standing-orders/${standingOrderId}/occurrences/${orderId}`);
    return response.data;
  }

  async updateStandingOrderOccurrence(standingOrderId: string, orderId: string, updateData: any) {
    const response = await this.api.put(`/admin/standing-orders/${standingOrderId}/occurrences/${orderId}`, updateData);
    return response.data;
  }

  // Stock Reset Methods
  async resetAllStock() {
    const response = await this.api.post('/admin/stock/reset-all');
    return response.data;
  }

  async getStockResetHistory(limit: number = 30) {
    const response = await this.api.get(`/admin/stock/reset-history?limit=${limit}`);
    return response.data;
  }

  async getProductCodes() {
    const response = await this.api.get('/admin/product-codes');
    return response.data;
  }

  async updateProductCodes(mappings: { product_id: string; product_code: number }[]) {
    const response = await this.api.put('/admin/product-codes', mappings);
    return response.data;
  }

  // Product Whitelist Management
  async getUserAllowedProducts(userId: string) {
    const response = await this.api.get(`/admin/users/${userId}/allowed-products`);
    return response.data;
  }

  async updateUserAllowedProducts(userId: string, productIds: string[]) {
    const response = await this.api.put(`/admin/users/${userId}/allowed-products`, { product_ids: productIds });
    return response.data;
  }

  // Staff Checklist APIs
  async getCleaningTasks() {
    const response = await this.api.get('/admin/cleaning-tasks');
    return response.data;
  }

  async updateCleaningTasks(data: { daily_tasks?: string[]; weekly_tasks?: any }) {
    const response = await this.api.put('/admin/cleaning-tasks', data);
    return response.data;
  }

  async getStaffList() {
    const response = await this.api.get('/admin/staff-list');
    return response.data;
  }

  async addStaffMember(name: string) {
    const response = await this.api.post('/admin/staff-list/add', { name });
    return response.data;
  }

  async removeStaffMember(staffId: string) {
    const response = await this.api.delete(`/admin/staff-list/${staffId}`);
    return response.data;
  }

  // Section-specific Tasks APIs (for all sections including Top Room)
  async getSectionTasks(sectionKey: string) {
    const response = await this.api.get(`/admin/section-tasks/${sectionKey}`);
    return response.data;
  }

  async updateSectionTasks(sectionKey: string, data: { daily_tasks?: string[]; weekly_tasks?: any; checklist_items?: any[] }) {
    const response = await this.api.put(`/admin/section-tasks/${sectionKey}`, data);
    return response.data;
  }

  // Section-specific Staff APIs (independent staff per section)
  async getSectionStaff(sectionKey: string) {
    const response = await this.api.get(`/admin/section-staff/${sectionKey}`);
    return response.data;
  }

  async addSectionStaff(sectionKey: string, name: string) {
    const response = await this.api.post(`/admin/section-staff/${sectionKey}/add`, { name });
    return response.data;
  }

  async removeSectionStaff(sectionKey: string, staffId: string) {
    const response = await this.api.delete(`/admin/section-staff/${sectionKey}/${staffId}`);
    return response.data;
  }

  // WhatsApp Numbers Management
  async getWhatsappNumbers() {
    const response = await this.api.get('/admin/whatsapp-numbers');
    return response.data;
  }

  async addWhatsappNumber(name: string, phone: string) {
    const response = await this.api.post('/admin/whatsapp-numbers/add', { name, phone });
    return response.data;
  }

  async deleteWhatsappNumber(numberId: string) {
    const response = await this.api.delete(`/admin/whatsapp-numbers/${numberId}`);
    return response.data;
  }

  // Route Codes Management
  async getRouteCodes() {
    const response = await this.api.get('/admin/route-codes');
    return response.data;
  }

  async createRouteCode(code: string, label: string) {
    const response = await this.api.post('/admin/route-codes', { code, label });
    return response.data;
  }

  async updateRouteCode(codeId: string, data: { code?: string; label?: string }) {
    const response = await this.api.put(`/admin/route-codes/${codeId}`, data);
    return response.data;
  }

  async deleteRouteCode(codeId: string) {
    const response = await this.api.delete(`/admin/route-codes/${codeId}`);
    return response.data;
  }

  // Route Summary Report
  async getRouteSummary(routeType: string, date?: string) {
    const params: any = { route_type: routeType };
    if (date) params.date = date;
    const response = await this.api.get('/admin/reports/route-summary', { params });
    return response.data;
  }

  async checkShortages(date?: string) {
    const params: any = {};
    if (date) params.date = date;
    const response = await this.api.get('/admin/reports/shortage-check', { params });
    return response.data;
  }

  async shiftCustomerRoute(customerId: string, date: string, newRouteCode: string) {
    const response = await this.api.post('/admin/reports/shift-customer-route', {
      customer_id: customerId,
      date,
      new_route_code: newRouteCode,
    });
    return response.data;
  }

  // Product Restrictions
  async getProductRestrictions() {
    const response = await this.api.get('/admin/product-restrictions');
    return response.data;
  }

  async createProductRestriction(data: { product_id: string; unavailable_days: number[]; max_daily_quantity: number }) {
    const response = await this.api.post('/admin/product-restrictions', data);
    return response.data;
  }

  async updateProductRestriction(restrictionId: string, data: { unavailable_days?: number[]; max_daily_quantity?: number }) {
    const response = await this.api.put(`/admin/product-restrictions/${restrictionId}`, data);
    return response.data;
  }

  async deleteProductRestriction(restrictionId: string) {
    const response = await this.api.delete(`/admin/product-restrictions/${restrictionId}`);
    return response.data;
  }

  async checkProductRestriction(productId: string, quantity: number, deliveryDate?: string) {
    const params: any = { product_id: productId, quantity };
    if (deliveryDate) params.delivery_date = deliveryDate;
    const response = await this.api.get('/product-restrictions/check', { params });
    return response.data;
  }
}

export default new ApiService();
