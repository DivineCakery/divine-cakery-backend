import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import apiService from '../../services/api';
import { useAuthStore } from '../../store';
import { showAlert } from '../../utils/alerts';

export default function DashboardScreen() {
  const router = useRouter();
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingApprovalsCount, setPendingApprovalsCount] = useState(0);
  const [dailyReportsExpanded, setDailyReportsExpanded] = useState(false);
  const { logout, user } = useAuthStore();

  const accessLevel = user?.admin_access_level || 'full';

  console.log('Dashboard - User:', user?.username, 'Access Level:', accessLevel);

  const handleLogout = () => {
    showAlert(
      'Logout Confirmation',
      'Are you sure you want to logout from admin panel?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Logout',
          style: 'destructive',
          onPress: async () => {
            await logout();
            router.replace('/');
          }
        }
      ]
    );
  };

  useEffect(() => {
    fetchStats();
    fetchPendingApprovals();
  }, []);

  // Refresh stats and pending approvals when screen comes into focus
  useFocusEffect(
    React.useCallback(() => {
      fetchStats();
      fetchPendingApprovals();
    }, [])
  );

  const fetchStats = async () => {
    try {
      const data = await apiService.getAdminStats();
      setStats(data);
    } catch (error) {
      console.error('Error fetching stats:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const fetchPendingApprovals = async () => {
    try {
      const data = await apiService.getPendingUsers();
      setPendingApprovalsCount(data.length);
    } catch (error) {
      console.error('Error fetching pending approvals:', error);
      setPendingApprovalsCount(0);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchStats();
    fetchPendingApprovals();
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#8B4513" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#8B4513']} />
      }
    >
      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.headerTitle}>Admin Dashboard</Text>
          <Text style={styles.headerSubtitle}>Divine Cakery Management</Text>
        </View>
        <TouchableOpacity onPress={handleLogout} style={styles.logoutButton}>
          <Ionicons name="log-out-outline" size={24} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.statsContainer}>
        {(accessLevel === 'full' || accessLevel === 'limited') && (
          <>
            <View style={styles.statsRow}>
              {accessLevel === 'full' && (
                <TouchableOpacity 
                  style={[styles.statCard, { backgroundColor: '#4CAF50' }]}
                  onPress={() => router.push('/(admin)/manage-users')}
                  activeOpacity={0.7}
                >
                  <MaterialCommunityIcons name="account-group" size={40} color="#fff" />
                  <Text style={styles.statNumber}>{stats?.total_users || 0}</Text>
                  <Text style={styles.statLabel}>Total Customers</Text>
                  <Ionicons name="arrow-forward-circle" size={20} color="#fff" style={styles.arrowIcon} />
                </TouchableOpacity>
              )}

              {accessLevel !== 'reports' && (
                <TouchableOpacity 
                  style={[styles.statCard, { backgroundColor: '#2196F3' }]}
                  onPress={() => router.push('/(admin)/manage-products')}
                  activeOpacity={0.7}
                >
                  <MaterialCommunityIcons name="bread-slice" size={40} color="#fff" />
                  <Text style={styles.statNumber}>{stats?.total_products || 0}</Text>
                  <Text style={styles.statLabel}>Products</Text>
                  <Ionicons name="arrow-forward-circle" size={20} color="#fff" style={styles.arrowIcon} />
                </TouchableOpacity>
              )}

              {accessLevel !== 'reports' && (
                <TouchableOpacity 
                  style={[styles.statCard, { backgroundColor: '#f44336' }]}
                  onPress={() => router.push('/(admin)/manage-orders')}
                  activeOpacity={0.7}
                >
                  <Ionicons name="time" size={40} color="#fff" />
                  <Text style={styles.statNumber}>{stats?.pending_orders || 0}</Text>
                  <Text style={styles.statLabel}>Pending Orders</Text>
                  <Ionicons name="arrow-forward-circle" size={20} color="#fff" style={styles.arrowIcon} />
                </TouchableOpacity>
              )}
            </View>

            {accessLevel !== 'limited' && (
              <>
                {/* Revenue sections removed for cleaner dashboard */}
              </>
            )}
          </>
        )}

        <View style={styles.settingsSection}>
          <Text style={styles.sectionTitle}>
            {accessLevel === 'reports' ? 'Reports' : accessLevel === 'limited' ? 'Reports' : 'Settings & Reports'}
          </Text>
          
          {(accessLevel === 'full' || accessLevel === 'limited' || accessLevel === 'reports') && (
            <TouchableOpacity
              style={styles.settingsButton}
              onPress={() => router.push('/(admin)/reports' as any)}
            >
              <Ionicons name="bar-chart-outline" size={24} color="#8B4513" />
              <View style={styles.settingsButtonText}>
                <Text style={styles.settingsButtonTitle}>Daily Items Report</Text>
                <Text style={styles.settingsButtonSubtitle}>View item-wise orders and revenue</Text>
              </View>
              <Ionicons name="chevron-forward" size={24} color="#999" />
            </TouchableOpacity>
          )}

          {(accessLevel === 'full' || accessLevel === 'limited') && (
            <TouchableOpacity
              style={[styles.settingsButton, { marginTop: 10 }]}
              onPress={() => router.push('/(admin)/route-summaries' as any)}
            >
              <Ionicons name="map-outline" size={24} color="#8B4513" />
              <View style={styles.settingsButtonText}>
                <Text style={styles.settingsButtonTitle}>Route Summaries</Text>
                <Text style={styles.settingsButtonSubtitle}>Delivery route reports by trip type</Text>
              </View>
              <Ionicons name="chevron-forward" size={24} color="#999" />
            </TouchableOpacity>
          )}

          {accessLevel === 'full' && (
            <>
              <TouchableOpacity
                style={[styles.settingsButton, { marginTop: 10 }]}
                onPress={() => router.push('/(admin)/pending-approvals' as any)}
              >
                <View style={styles.iconWithBadge}>
                  <Ionicons name="person-add" size={24} color="#FF5722" />
                  {pendingApprovalsCount > 0 && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{pendingApprovalsCount}</Text>
                    </View>
                  )}
                </View>
                <View style={styles.settingsButtonText}>
                  <Text style={styles.settingsButtonTitle}>Pending Approvals</Text>
                  <Text style={styles.settingsButtonSubtitle}>Approve or reject new customer registrations</Text>
                </View>
                <Ionicons name="chevron-forward" size={24} color="#999" />
              </TouchableOpacity>
            </>
          )}

          {(accessLevel === 'full' || accessLevel === 'limited') && (
              <TouchableOpacity
                style={[styles.settingsButton, { marginTop: 10 }]}
                onPress={() => router.push('/(admin)/admin-place-order' as any)}
              >
                <Ionicons name="cart-outline" size={24} color="#2E7D32" />
                <View style={styles.settingsButtonText}>
                  <Text style={styles.settingsButtonTitle}>Place Order / Payments</Text>
                  <Text style={styles.settingsButtonSubtitle}>Place orders for customers and record payments</Text>
                </View>
                <Ionicons name="chevron-forward" size={24} color="#999" />
              </TouchableOpacity>
          )}

          {accessLevel === 'full' && (
            <>
              <TouchableOpacity
                style={[styles.settingsButton, { marginTop: 10 }]}
                onPress={() => router.push('/(admin)/manage-categories' as any)}
              >
                <Ionicons name="albums-outline" size={24} color="#8B4513" />
                <View style={styles.settingsButtonText}>
                  <Text style={styles.settingsButtonTitle}>Manage Categories</Text>
                  <Text style={styles.settingsButtonSubtitle}>Add and organize product categories</Text>
                </View>
                <Ionicons name="chevron-forward" size={24} color="#999" />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.settingsButton, { marginTop: 10 }]}
                onPress={() => router.push('/(admin)/manage-discounts' as any)}
              >
                <Ionicons name="pricetag-outline" size={24} color="#8B4513" />
                <View style={styles.settingsButtonText}>
                  <Text style={styles.settingsButtonTitle}>Manage Discounts</Text>
                  <Text style={styles.settingsButtonSubtitle}>Create and manage customer discounts</Text>
                </View>
                <Ionicons name="chevron-forward" size={24} color="#999" />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.settingsButton, { marginTop: 10 }]}
                onPress={() => router.push('/(admin)/manage-route-codes' as any)}
              >
                <Ionicons name="map-outline" size={24} color="#8B4513" />
                <View style={styles.settingsButtonText}>
                  <Text style={styles.settingsButtonTitle}>Manage Route Codes</Text>
                  <Text style={styles.settingsButtonSubtitle}>Delivery route codes for customers</Text>
                </View>
                <Ionicons name="chevron-forward" size={24} color="#999" />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.settingsButton, { marginTop: 10 }]}
                onPress={() => router.push('/(admin)/delivery-settings' as any)}
              >
                <Ionicons name="bicycle-outline" size={24} color="#8B4513" />
                <View style={styles.settingsButtonText}>
                  <Text style={styles.settingsButtonTitle}>Delivery Settings</Text>
                  <Text style={styles.settingsButtonSubtitle}>Configure delivery charges</Text>
                </View>
                <Ionicons name="chevron-forward" size={24} color="#999" />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.settingsButton, { marginTop: 10 }]}
                onPress={() => router.push('/(admin)/delivery-notes' as any)}
              >
                <Ionicons name="notifications-outline" size={24} color="#8B4513" />
                <View style={styles.settingsButtonText}>
                  <Text style={styles.settingsButtonTitle}>Delivery Notes</Text>
                  <Text style={styles.settingsButtonSubtitle}>Manage customer delivery notifications</Text>
                </View>
                <Ionicons name="chevron-forward" size={24} color="#999" />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.settingsButton, { marginTop: 10 }]}
                onPress={() => router.push('/(admin)/order-restrictions' as any)}
              >
                <Ionicons name="ban-outline" size={24} color="#8B4513" />
                <View style={styles.settingsButtonText}>
                  <Text style={styles.settingsButtonTitle}>Order Restrictions</Text>
                  <Text style={styles.settingsButtonSubtitle}>Set product availability & daily limits</Text>
                </View>
                <Ionicons name="chevron-forward" size={24} color="#999" />
              </TouchableOpacity>
            </>
          )}

          {/* Standing Orders - Available for Full and Limited Access */}
          {(accessLevel.toLowerCase() === 'full' || accessLevel.toLowerCase() === 'limited') && (
            <TouchableOpacity
              style={[styles.settingsButton, { marginTop: 10 }]}
              onPress={() => router.push('/(admin)/standing-orders' as any)}
            >
              <Ionicons name="repeat" size={24} color="#8B4513" />
              <View style={styles.settingsButtonText}>
                <Text style={styles.settingsButtonTitle}>Standing Orders</Text>
                <Text style={styles.settingsButtonSubtitle}>Create recurring orders for customers</Text>
              </View>
              <Ionicons name="chevron-forward" size={24} color="#999" />
            </TouchableOpacity>
          )}

          {/* Daily Reports Section - Full Access Admin Only */}
          {accessLevel.toLowerCase() === 'full' && (
            <View style={styles.dailyReportsSection}>
              <TouchableOpacity 
                style={styles.dailyReportsHeader}
                onPress={() => setDailyReportsExpanded(!dailyReportsExpanded)}
              >
                <Ionicons name="document-text-outline" size={22} color="#4CAF50" />
                <Text style={styles.dailyReportsTitle}>Daily Reports</Text>
                <Ionicons 
                  name={dailyReportsExpanded ? "chevron-up" : "chevron-down"} 
                  size={22} 
                  color="#4CAF50" 
                />
              </TouchableOpacity>
              
              {dailyReportsExpanded && (
                <View style={styles.dailyReportsContent}>
                  {/* Top Room */}
                  <TouchableOpacity
                    style={styles.dailyReportItem}
                    onPress={() => router.push('/(admin)/top-room-report' as any)}
                  >
                    <Ionicons name="clipboard-outline" size={20} color="#4CAF50" />
                    <Text style={styles.dailyReportItemText}>Top Room</Text>
                    <Ionicons name="chevron-forward" size={18} color="#4CAF50" />
                  </TouchableOpacity>

                  {/* Dough Section */}
                  <TouchableOpacity
                    style={styles.dailyReportItem}
                    onPress={() => router.push('/(admin)/dough-section-report' as any)}
                  >
                    <Ionicons name="clipboard-outline" size={20} color="#4CAF50" />
                    <Text style={styles.dailyReportItemText}>Dough Section</Text>
                    <Ionicons name="chevron-forward" size={18} color="#4CAF50" />
                  </TouchableOpacity>

                  {/* Packing Section */}
                  <TouchableOpacity
                    style={styles.dailyReportItem}
                    onPress={() => router.push('/(admin)/packing-section-report' as any)}
                  >
                    <Ionicons name="clipboard-outline" size={20} color="#4CAF50" />
                    <Text style={styles.dailyReportItemText}>Packing Section</Text>
                    <Ionicons name="chevron-forward" size={18} color="#4CAF50" />
                  </TouchableOpacity>

                  {/* Angels/Prep Section */}
                  <TouchableOpacity
                    style={styles.dailyReportItem}
                    onPress={() => router.push('/(admin)/angels-prep-report' as any)}
                  >
                    <Ionicons name="clipboard-outline" size={20} color="#4CAF50" />
                    <Text style={styles.dailyReportItemText}>Angels/Prep Section</Text>
                    <Ionicons name="chevron-forward" size={18} color="#4CAF50" />
                  </TouchableOpacity>

                  {/* Cleaning/Facilities Team */}
                  <TouchableOpacity
                    style={styles.dailyReportItem}
                    onPress={() => router.push('/(admin)/cleaning-facilities-report' as any)}
                  >
                    <Ionicons name="clipboard-outline" size={20} color="#4CAF50" />
                    <Text style={styles.dailyReportItemText}>Cleaning/Facilities Team</Text>
                    <Ionicons name="chevron-forward" size={18} color="#4CAF50" />
                  </TouchableOpacity>

                  {/* Supervisor */}
                  <TouchableOpacity
                    style={styles.dailyReportItem}
                    onPress={() => router.push('/(admin)/supervisor-report' as any)}
                  >
                    <Ionicons name="clipboard-outline" size={20} color="#4CAF50" />
                    <Text style={styles.dailyReportItemText}>Supervisor</Text>
                    <Ionicons name="chevron-forward" size={18} color="#4CAF50" />
                  </TouchableOpacity>

                  {/* Sales Team */}
                  <TouchableOpacity
                    style={styles.dailyReportItem}
                    onPress={() => router.push('/(admin)/sales-team-report' as any)}
                  >
                    <Ionicons name="clipboard-outline" size={20} color="#4CAF50" />
                    <Text style={styles.dailyReportItemText}>Sales Team</Text>
                    <Ionicons name="chevron-forward" size={18} color="#4CAF50" />
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF8DC',
  },
  scrollContent: {
    paddingBottom: 100,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFF8DC',
  },
  header: {
    backgroundColor: '#8B4513',
    padding: 20,
    paddingTop: 50,
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerText: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#FFF8DC',
    marginTop: 2,
  },
  logoutButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  logoutButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  statsContainer: {
    padding: 15,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 15,
  },
  statCard: {
    flex: 1,
    borderRadius: 15,
    padding: 20,
    marginHorizontal: 5,
    alignItems: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    position: 'relative',
  },
  statNumber: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#fff',
    marginVertical: 10,
  },
  statLabel: {
    fontSize: 12,
    color: '#fff',
    textAlign: 'center',
  },
  arrowIcon: {
    position: 'absolute',
    top: 10,
    right: 10,
    opacity: 0.7,
  },
  revenueCard: {
    borderRadius: 15,
    padding: 30,
    alignItems: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  revenueLabel: {
    fontSize: 16,
    color: '#FFF8DC',
    marginTop: 15,
  },
  revenueAmount: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#fff',
    marginTop: 10,
  },
  revenueSubtext: {
    fontSize: 12,
    color: '#FFF8DC',
    marginTop: 5,
    opacity: 0.8,
  },
  revenueBreakdown: {
    marginTop: 15,
  },
  breakdownTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#8B4513',
    marginBottom: 10,
  },
  breakdownCard: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 20,
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  breakdownItem: {
    alignItems: 'center',
    flex: 1,
  },
  breakdownLabel: {
    fontSize: 12,
    color: '#666',
    marginTop: 8,
  },
  breakdownValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#8B4513',
    marginTop: 5,
  },
  breakdownDivider: {
    width: 1,
    backgroundColor: '#E0E0E0',
    marginHorizontal: 10,
  },
  breakdownDivider2: {
    height: 1,
    backgroundColor: '#E0E0E0',
    marginVertical: 15,
  },
  dailyRevenueSection: {
    marginTop: 15,
  },
  dailyRevenueTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#8B4513',
    marginBottom: 10,
  },
  dailyRevenueCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 15,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  dailyRevenueLeft: {
    flex: 1,
  },
  dailyRevenueDay: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  dailyRevenueDate: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  dailyRevenueRight: {
    alignItems: 'flex-end',
  },
  dailyRevenueAmount: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  dailyRevenueOrders: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },
  settingsSection: {
    marginTop: 15,
  },
  settingsButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 15,
    borderRadius: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  settingsButtonText: {
    flex: 1,
    marginLeft: 12,
  },
  settingsButtonTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  settingsButtonSubtitle: {
    fontSize: 12,
    color: '#666',
    marginTop: 2,
  },
  iconWithBadge: {
    position: 'relative',
    width: 24,
    height: 24,
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -8,
    backgroundColor: '#FF0000',
    borderRadius: 10,
    minWidth: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 5,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: 'bold',
  },
  dailyReportsSection: {
    marginTop: 16,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#4CAF50',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    overflow: 'hidden',
  },
  dailyReportsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    backgroundColor: '#f0fff0',
  },
  dailyReportsTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: 'bold',
    color: '#4CAF50',
    marginLeft: 10,
  },
  dailyReportsContent: {
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  dailyReportItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: '#f9fff9',
    borderRadius: 8,
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#e0f0e0',
  },
  dailyReportItemText: {
    flex: 1,
    fontSize: 14,
    color: '#4CAF50',
    fontWeight: '500',
    marginLeft: 10,
  },
});
