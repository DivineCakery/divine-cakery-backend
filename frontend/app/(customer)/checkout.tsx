import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  TextInput,
  Linking,
  AppState,
  Platform,
  Modal,
} from 'react-native';
import { showAlert } from '../../utils/alerts';
import { useRouter, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import apiService from '../../services/api';
import { useCartStore, useAuthStore } from '../../store';
import { DIVINE_WHATSAPP_NUMBER, getOrderConfirmationMessage, DIVINE_WHATSAPP_CUSTOMER_SUPPORT } from '../../constants/whatsapp';

export default function CheckoutScreen() {
  const router = useRouter();
  const { items, getTotalAmount, clearCart } = useCartStore();
  const { user, refreshUser } = useAuthStore();
  const [wallet, setWallet] = useState<any>(null);
  const [paymentMethod, setPaymentMethod] = useState<'wallet' | 'upi' | 'pay_later'>('wallet');
  // Default to 'delivery' - customer can manually change to 'pickup'
  const [orderType, setOrderType] = useState<'pickup' | 'delivery'>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState(user?.address || '');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [deliveryCharge, setDeliveryCharge] = useState(0);
  const [discount, setDiscount] = useState<any>(null);
  const [payLaterEnabled, setPayLaterEnabled] = useState(false);
  const [payLaterMaxLimit, setPayLaterMaxLimit] = useState(0);
  const [deliveryDateInfo, setDeliveryDateInfo] = useState<any>(null);
  
  // Payment pending state
  const [showPaymentPending, setShowPaymentPending] = useState(false);
  const [pendingTransactionId, setPendingTransactionId] = useState<string | null>(null);
  const [checkingPayment, setCheckingPayment] = useState(false);
  const [paymentCheckMessage, setPaymentCheckMessage] = useState('');

  const subtotal = getTotalAmount();
  const appliedDeliveryCharge = orderType === 'delivery' && !user?.delivery_charge_waived ? deliveryCharge : 0;
  const discountAmount = discount?.has_discount 
    ? (discount.discount.discount_type === 'percentage' 
        ? (subtotal * discount.discount.discount_value) / 100 
        : discount.discount.discount_value)
    : 0;
  const totalAmount = subtotal + appliedDeliveryCharge - discountAmount;
  
  // Check if Pay Later is available for this order
  const canUsePayLater = payLaterEnabled && totalAmount <= payLaterMaxLimit;
  const payLaterExceedsLimit = payLaterEnabled && totalAmount > payLaterMaxLimit;

  // Get delivery date from backend (IST timezone) or fallback to local calculation
  const getDeliveryDate = () => {
    // Use backend-calculated delivery date if available
    if (deliveryDateInfo?.delivery_date_formatted) {
      return deliveryDateInfo.delivery_date_formatted;
    }
    
    // Fallback: Calculate locally (may be inaccurate for non-IST timezones)
    const now = new Date();
    const currentHour = now.getHours();
    
    const deliveryDate = new Date(now);
    
    // If order is placed after 4 AM, add 1 day
    if (currentHour >= 4) {
      deliveryDate.setDate(now.getDate() + 1);
    }
    // If before 4 AM, delivery is same day (no change needed)
    
    return deliveryDate.toLocaleDateString('en-IN', { 
      weekday: 'long', 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    });
  };

  // Fetch delivery date from backend
  const fetchDeliveryDate = async () => {
    try {
      const data = await apiService.getExpectedDeliveryDate();
      setDeliveryDateInfo(data);
    } catch (error) {
      console.error('Error fetching delivery date:', error);
      // Will use fallback local calculation
    }
  };

  useEffect(() => {
    fetchDeliveryCharge();
  }, [(user as any)?.delivery_charge_option]);

  useEffect(() => {
    fetchWallet();
    fetchCustomerDiscount();
    fetchPayLaterStatus();
    fetchDeliveryDate();
  }, []);

  // Refresh wallet balance when screen gains focus (real-time update)
  useFocusEffect(
    React.useCallback(() => {
      console.log('Checkout screen focused - refreshing wallet');
      fetchWallet();
      refreshUser(); // Update user data in store including wallet balance
      // Also check pending payment when user returns to this screen
      if (showPaymentPending && pendingTransactionId) {
        handleCheckPayment();
      }
    }, [showPaymentPending, pendingTransactionId])
  );

  // Poll for payment status - called when user taps "I've Completed Payment"
  const handleCheckPayment = async () => {
    if (!pendingTransactionId) return;
    setCheckingPayment(true);
    setPaymentCheckMessage('');
    
    let paymentConfirmed = false;
    let pollAttempts = 0;
    const maxAttempts = 15;
    
    while (pollAttempts < maxAttempts && !paymentConfirmed) {
      try {
        await new Promise(resolve => setTimeout(resolve, 2000));
        const txStatus = await apiService.getTransactionStatus(pendingTransactionId);
        console.log(`Poll attempt ${pollAttempts + 1}: status=${txStatus.status}, order=${txStatus.order_created}`);
        
        if (txStatus.status === 'success' && txStatus.order_created) {
          paymentConfirmed = true;
          clearCart();
          await refreshUser();
          setShowPaymentPending(false);
          setPendingTransactionId(null);
          setCheckingPayment(false);
          setPaymentCheckMessage('');
          
          showAlert('Order Placed Successfully!', 'Your payment was successful.', [
            { text: 'View My Orders', onPress: () => router.replace('/(customer)/orders') }
          ]);
          return;
        }
      } catch (error) {
        console.error('Error checking payment:', error);
      }
      pollAttempts++;
    }
    
    // Payment not confirmed yet — show gentle inline message, NO scary alert
    setCheckingPayment(false);
    setPaymentCheckMessage('Still processing... Please wait a moment and tap "Check Again".');
  };

  const handleCancelPendingPayment = () => {
    setShowPaymentPending(false);
    setPendingTransactionId(null);
    setCheckingPayment(false);
    setPaymentCheckMessage('');
  };

  const fetchWallet = async () => {
    try {
      const data = await apiService.getWallet();
      console.log('Wallet fetched in checkout:', data);
      setWallet(data);
    } catch (error) {
      console.error('Error fetching wallet:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchDeliveryCharge = async () => {
    try {
      const data = await apiService.getDeliveryCharge();
      const option = (user as any)?.delivery_charge_option || 'DC1';
      setDeliveryCharge(data.charges?.[option] ?? data.delivery_charge ?? 0);
    } catch (error) {
      console.error('Error fetching delivery charge:', error);
    }
  };

  const fetchCustomerDiscount = async () => {
    try {
      if (user?.id) {
        const data = await apiService.getCustomerDiscount(user.id);
        setDiscount(data);
      }
    } catch (error) {
      console.error('Error fetching discount:', error);
    }
  };

  const fetchPayLaterStatus = async () => {
    try {
      // Check if user has pay_later_enabled and pay_later_max_limit from their profile
      if (user) {
        setPayLaterEnabled(user.pay_later_enabled || false);
        setPayLaterMaxLimit(user.pay_later_max_limit || 0);
      }
    } catch (error) {
      console.error('Error fetching pay later status:', error);
    }
  };

  const sendWhatsAppMessage = async (orderId: string) => {
    try {
      const message = getOrderConfirmationMessage(orderId, getDeliveryDate());
      const whatsappUrl = `whatsapp://send?phone=${DIVINE_WHATSAPP_NUMBER}&text=${encodeURIComponent(message)}`;
      
      const canOpen = await Linking.canOpenURL(whatsappUrl);
      if (canOpen) {
        await Linking.openURL(whatsappUrl);
      } else {
        showAlert('WhatsApp not installed', 'Please install WhatsApp to receive order confirmation');
      }
    } catch (error) {
      console.error('Error opening WhatsApp:', error);
    }
  };

  const handleContactUs = () => {
    showAlert(
      'Contact Divine Cakery',
      'Please leave us a message if phone is unanswered. We will respond as soon as possible.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Open WhatsApp',
          onPress: async () => {
            try {
              const whatsappUrl = `whatsapp://send?phone=${DIVINE_WHATSAPP_CUSTOMER_SUPPORT}`;
              const canOpen = await Linking.canOpenURL(whatsappUrl);
              if (canOpen) {
                await Linking.openURL(whatsappUrl);
              } else {
                const webUrl = `https://wa.me/${DIVINE_WHATSAPP_CUSTOMER_SUPPORT}`;
                await Linking.openURL(webUrl);
              }
            } catch (error) {
              showAlert('Error', 'Could not open WhatsApp');
            }
          },
        },
      ]
    );
  };

  const handlePlaceOrder = async () => {
    // Address is optional for delivery orders
    // if (orderType === 'delivery' && !deliveryAddress.trim()) {
    //   showAlert('Error', 'Please enter delivery address');
    //   return;
    // }

    if (paymentMethod === 'wallet' && wallet.balance < totalAmount) {
      showAlert('Insufficient Balance', 'Please add money to wallet or choose Instant Payment');
      return;
    }

    if (paymentMethod === 'pay_later' && payLaterExceedsLimit) {
      showAlert('Order Limit Exceeded', 'Your order value exceeds the pay later limit. Please contact Divine Cakery or choose another payment method.');
      return;
    }

    // Check for delivery notes
    try {
      const deliveryNotesData = await apiService.getCustomerDeliveryNotes();
      
      if (deliveryNotesData.enabled && deliveryNotesData.message) {
        // Show delivery notes popup
        showAlert(
          'Special Delivery Note',
          deliveryNotesData.message,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Continue Order', onPress: () => proceedWithOrder() }
          ]
        );
      } else {
        // No delivery notes, proceed directly
        await proceedWithOrder();
      }
    } catch (error) {
      console.error('Error fetching delivery notes:', error);
      // If error, proceed without notes
      await proceedWithOrder();
    }
  };

  const proceedWithOrder = async () => {
    // Check if user is authenticated
    if (!user || !user.id) {
      showAlert('Authentication Required', 'Please log in to place an order');
      router.replace('/login');
      return;
    }

    setPlacing(true);
    try {
      const orderData = {
        items: items.map(item => ({
          product_id: item.product_id,
          product_name: item.product_name,
          quantity: item.quantity,
          price: item.price,
          subtotal: item.subtotal,
        })),
        subtotal: subtotal,
        delivery_charge: appliedDeliveryCharge,
        discount_amount: discountAmount,
        total_amount: totalAmount,
        payment_method: paymentMethod,
        order_type: orderType,
        delivery_address: orderType === 'delivery' ? deliveryAddress : undefined,
        notes: notes || undefined,
      };

      if (paymentMethod === 'upi') {
        // UPI/Razorpay payment
        const paymentData = await apiService.createPaymentOrder({
          amount: totalAmount,
          transaction_type: 'order_payment',
          notes: {
            order_data: {
              customer_id: user?.id,
              items: items.map(item => ({
                product_id: item.product_id,
                product_name: item.product_name,
                quantity: item.quantity,
                price: item.price,
                subtotal: item.subtotal,
              })),
              total_amount: totalAmount,
              delivery_address: orderType === 'delivery' ? deliveryAddress : undefined,
              delivery_notes: notes || undefined,
              payment_method: 'razorpay',
              order_type: orderType
            }
          }
        });
        
        if (!paymentData.payment_link_url) {
          throw new Error('Failed to create payment link');
        }
        
        const transactionId = paymentData.transaction_id;
        console.log('Payment transaction created:', transactionId);
        
        // Store transaction ID and show pending modal
        setPendingTransactionId(transactionId);
        setPlacing(false);
        
        // Open payment link in device's default browser (stays open during app switches)
        await Linking.openURL(paymentData.payment_link_url);
        
        // Show the "Payment Pending" modal - user will tap button when done
        setShowPaymentPending(true);
        return; // Exit early - the modal handles the rest

      } else {
        // Wallet or Pay Later payment
        const response = await apiService.createOrder(orderData);
        
        clearCart();
        await refreshUser();
        
        const successMessage = paymentMethod === 'pay_later' 
          ? 'Order placed successfully! You can pay upon delivery.' 
          : 'Order placed successfully! You will receive a confirmation soon.';
        
        showAlert('Success', successMessage, [
          { text: 'OK', onPress: () => router.replace('/(customer)/orders') },
        ]);
        setPlacing(false);
      }
    } catch (error: any) {
      console.error('Error placing order:', error);
      console.error('Error response:', error.response);
      
      // Handle authentication errors specifically
      if (error.response?.status === 401 || error.response?.data?.detail === 'Not authenticated') {
        showAlert(
          'Session Expired', 
          'Your session has expired. Please log in again.',
          [{ text: 'OK', onPress: () => router.replace('/login') }]
        );
      } else {
        showAlert('Error', error.response?.data?.detail || error.message || 'Failed to place order. Please try again.');
      }
      setPlacing(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#8B4513" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Checkout</Text>
        <TouchableOpacity onPress={handleContactUs} style={styles.contactButton}>
          <Ionicons name="chatbubble-ellipses-outline" size={22} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.section}>
        <View style={styles.card}>
          {items.map((item) => (
            <View key={item.product_id} style={styles.orderItem}>
              <Text style={styles.itemName}>{item.product_name}</Text>
              <Text style={styles.itemDetails}>
                {item.quantity} x ₹{item.price.toFixed(2)} = ₹{item.subtotal.toFixed(2)}
              </Text>
            </View>
          ))}
          <View style={styles.divider} />
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Subtotal:</Text>
            <Text style={styles.priceValue}>₹{subtotal.toFixed(2)}</Text>
          </View>
          {orderType === 'delivery' && (
            <View style={styles.priceRow}>
              <Text style={styles.priceLabel}>
                Delivery Charge:
                {user?.delivery_charge_waived && <Text style={styles.waivedText}> (Waived)</Text>}
              </Text>
              <Text style={[styles.priceValue, user?.delivery_charge_waived && styles.waivedText]}>
                {user?.delivery_charge_waived ? '₹0.00' : `₹${appliedDeliveryCharge.toFixed(2)}`}
              </Text>
            </View>
          )}
          {discount?.has_discount && (
            <View style={styles.priceRow}>
              <Text style={[styles.priceLabel, styles.discountText]}>
                Discount ({discount.discount.discount_type === 'percentage' 
                  ? `${discount.discount.discount_value}%` 
                  : `₹${discount.discount.discount_value}`}):
              </Text>
              <Text style={[styles.priceValue, styles.discountText]}>-₹{discountAmount.toFixed(2)}</Text>
            </View>
          )}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Total Amount:</Text>
            <Text style={styles.totalAmount}>₹{totalAmount.toFixed(2)}</Text>
          </View>
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.orderTypeContainer}>
          {!user?.onsite_pickup_only && (
            <TouchableOpacity
              style={[styles.orderTypeButton, orderType === 'delivery' && styles.orderTypeButtonActive]}
              onPress={() => setOrderType('delivery')}
            >
              <Ionicons 
                name="bicycle" 
                size={20} 
                color={orderType === 'delivery' ? '#fff' : '#8B4513'} 
              />
              <Text style={[styles.orderTypeText, orderType === 'delivery' && styles.orderTypeTextActive]}>
                Delivery
              </Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.orderTypeButton, orderType === 'pickup' && styles.orderTypeButtonActive]}
            onPress={() => setOrderType('pickup')}
          >
            <Ionicons 
              name="basket" 
              size={20} 
              color={orderType === 'pickup' ? '#fff' : '#8B4513'} 
            />
            <Text style={[styles.orderTypeText, orderType === 'pickup' && styles.orderTypeTextActive]}>
              Pickup
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {orderType === 'delivery' && (
        <View style={styles.section}>
          <View style={styles.card}>
            <View style={styles.deliveryInfo}>
              <Ionicons name="calendar" size={20} color="#8B4513" />
              <Text style={styles.deliveryText}>{getDeliveryDate()}</Text>
            </View>
          </View>
        </View>
      )}

      {orderType === 'delivery' && (
        <View style={styles.section}>
          <View style={styles.card}>
            <TextInput
              style={styles.addressInput}
              placeholder="Enter delivery address"
              value={deliveryAddress}
              onChangeText={setDeliveryAddress}
              multiline
              numberOfLines={3}
            />
          </View>
        </View>
      )}

      <View style={styles.section}>
        <View style={styles.card}>
          <TextInput
            style={styles.notesInput}
            placeholder="Special instructions. eg. Need delivery before 11am"
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={2}
          />
        </View>
      </View>

      {user?.user_type === 'order_agent' && (
        <View style={styles.agentNotice}>
          <Ionicons name="information-circle" size={20} color="#2196F3" />
          <Text style={styles.agentNoticeText}>
            Order Agent Mode: Order will be placed without payment. Payment will be handled by the linked owner account.
          </Text>
        </View>
      )}

      {user?.user_type !== 'order_agent' && (
        <>
          {paymentMethod === 'upi' && (
            <View style={styles.paymentTip}>
              <Ionicons name="information-circle" size={20} color="#FF9800" />
              <Text style={styles.paymentTipText}>
                Payment opens in your browser. You can freely switch to check OTP and come back — the payment page stays open.
              </Text>
            </View>
          )}
          
          <View style={styles.section}>
            <TouchableOpacity
              style={[
                styles.paymentOption,
                paymentMethod === 'wallet' && styles.paymentOptionActive,
              ]}
              onPress={() => setPaymentMethod('wallet')}
            >
          <View style={styles.paymentOptionContent}>
            <Ionicons
              name={paymentMethod === 'wallet' ? 'radio-button-on' : 'radio-button-off'}
              size={24}
              color={paymentMethod === 'wallet' ? '#8B4513' : '#999'}
            />
            <View style={styles.paymentInfo}>
              <Text style={styles.paymentLabel}>Wallet</Text>
              <Text style={styles.paymentBalance}>
                Balance: ₹{wallet?.balance?.toFixed(2) || '0.00'}
              </Text>
            </View>
          </View>
          {wallet && wallet.balance < totalAmount && (
            <Text style={styles.insufficientText}>Insufficient balance</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.paymentOption,
            paymentMethod === 'upi' && styles.paymentOptionActive,
          ]}
          onPress={() => setPaymentMethod('upi')}
        >
          <View style={styles.paymentOptionContent}>
            <Ionicons
              name={paymentMethod === 'upi' ? 'radio-button-on' : 'radio-button-off'}
              size={24}
              color={paymentMethod === 'upi' ? '#8B4513' : '#999'}
            />
            <View style={styles.paymentInfo}>
              <Text style={styles.paymentLabel}>Instant Payment</Text>
              <Text style={styles.paymentSubtext}>Google Pay, PhonePe, Paytm, etc.</Text>
            </View>
          </View>
        </TouchableOpacity>

        {/* Pay Later Option - Only show if enabled for user */}
        {payLaterEnabled && (
          <TouchableOpacity
            style={[
              styles.paymentOption,
              paymentMethod === 'pay_later' && styles.paymentOptionActive,
              payLaterExceedsLimit && styles.paymentOptionDisabled,
            ]}
            onPress={() => {
              if (payLaterExceedsLimit) {
                showAlert(
                  'Order Limit Exceeded',
                  'Your order value exceeds limit. Please contact Divine Cakery'
                );
              } else {
                setPaymentMethod('pay_later');
              }
            }}
          >
            <View style={styles.paymentOptionContent}>
              <Ionicons
                name={paymentMethod === 'pay_later' ? 'radio-button-on' : 'radio-button-off'}
                size={24}
                color={paymentMethod === 'pay_later' ? '#E65100' : payLaterExceedsLimit ? '#ccc' : '#999'}
              />
              <View style={styles.paymentInfo}>
                <Text style={[styles.paymentLabel, payLaterExceedsLimit && styles.paymentLabelDisabled]}>
                  Pay Later
                </Text>
                <Text style={[styles.paymentSubtext, payLaterExceedsLimit && styles.paymentSubtextDisabled]}>
                  {payLaterExceedsLimit 
                    ? 'Order exceeds limit - Contact Divine Cakery' 
                    : 'Pay upon delivery'}
                </Text>
              </View>
              {payLaterExceedsLimit && (
                <Ionicons name="alert-circle" size={20} color="#ff9800" />
              )}
            </View>
          </TouchableOpacity>
        )}
        </View>
        </>
      )}

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.placeOrderButton, placing && styles.placeOrderButtonDisabled]}
          onPress={handlePlaceOrder}
          disabled={placing}
        >
          {placing ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Text style={styles.placeOrderButtonText}>
                Place Order - ₹{totalAmount.toFixed(2)}
              </Text>
              <Ionicons name="checkmark-circle" size={24} color="#fff" />
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* Payment Pending Modal - stays open until user confirms or cancels */}
      <Modal visible={showPaymentPending} animationType="slide" transparent onRequestClose={() => {}}>
        <View style={styles.paymentPendingOverlay}>
          <View style={styles.paymentPendingContent}>
            <View style={styles.paymentPendingIcon}>
              <Ionicons name="card-outline" size={48} color="#8B4513" />
            </View>
            <Text style={styles.paymentPendingTitle}>Complete Your Payment</Text>
            <Text style={styles.paymentPendingText}>
              The payment page is open in your browser.{'\n\n'}
              1. Switch to your browser to complete payment{'\n'}
              2. Enter OTP if required{'\n'}
              3. Come back here and tap the button below
            </Text>
            
            {paymentCheckMessage ? (
              <Text style={styles.paymentCheckMessage}>{paymentCheckMessage}</Text>
            ) : null}
            
            <TouchableOpacity
              style={[styles.checkPaymentButton, checkingPayment && styles.checkPaymentButtonDisabled]}
              onPress={handleCheckPayment}
              disabled={checkingPayment}
            >
              {checkingPayment ? (
                <View style={styles.checkingRow}>
                  <ActivityIndicator color="#fff" size="small" />
                  <Text style={styles.checkPaymentButtonText}>  Verifying payment...</Text>
                </View>
              ) : (
                <>
                  <Ionicons name="checkmark-circle" size={24} color="#fff" />
                  <Text style={styles.checkPaymentButtonText}>  {paymentCheckMessage ? 'Check Again' : "I've Completed Payment"}</Text>
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity style={styles.cancelPaymentButton} onPress={handleCancelPendingPayment} disabled={checkingPayment}>
              <Text style={styles.cancelPaymentButtonText}>Cancel Payment</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFF8DC',
  },
  agentNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#E3F2FD',
    padding: 16,
    margin: 20,
    borderRadius: 10,
    borderLeftWidth: 4,
    borderLeftColor: '#2196F3',
  },
  agentNoticeText: {
    flex: 1,
    marginLeft: 12,
    fontSize: 14,
    color: '#1565C0',
    lineHeight: 20,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#FFF8DC',
  },
  header: {
    backgroundColor: '#8B4513',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    paddingTop: 40,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#fff',
  },
  contactButton: {
    backgroundColor: '#FFF8DC',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#fff',
  },
  section: {
    padding: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
  },
  deliveryDateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 15,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  deliveryDateInfo: {
    marginLeft: 12,
    flex: 1,
  },
  deliveryDateLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  deliveryDateText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#8B4513',
  },
  orderItem: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  itemName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 5,
  },
  itemDetails: {
    fontSize: 14,
    color: '#666',
  },
  divider: {
    height: 1,
    backgroundColor: '#ddd',
    marginVertical: 10,
  },
  priceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
  },
  priceLabel: {
    fontSize: 15,
    color: '#666',
  },
  priceValue: {
    fontSize: 15,
    color: '#333',
    fontWeight: '500',
  },
  discountText: {
    color: '#4CAF50',
    fontWeight: 'bold',
  },
  waivedText: {
    color: '#FF9800',
    fontStyle: 'italic',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    marginTop: 8,
    borderTopWidth: 2,
    borderTopColor: '#8B4513',
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  totalAmount: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#8B4513',
  },
  addressInput: {
    fontSize: 16,
    color: '#333',
    minHeight: 80,
    textAlignVertical: 'top',
  },
  orderTypeContainer: {
    flexDirection: 'row',
    gap: 10,
  },
  orderTypeButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    padding: 10,
    backgroundColor: '#fff',
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#8B4513',
  },
  orderTypeButtonActive: {
    backgroundColor: '#8B4513',
    borderColor: '#8B4513',
  },
  orderTypeText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#8B4513',
  },
  orderTypeTextActive: {
    color: '#fff',
  },
  deliveryInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  deliveryText: {
    fontSize: 15,
    color: '#333',
    fontWeight: '500',
  },
  notesInput: {
    fontSize: 16,
    color: '#333',
    minHeight: 60,
    textAlignVertical: 'top',
  },
  paymentOption: {
    backgroundColor: '#fff',
    borderRadius: 15,
    padding: 15,
    marginBottom: 10,
    borderWidth: 2,
    borderColor: '#ddd',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  paymentOptionActive: {
    borderColor: '#8B4513',
  },
  paymentOptionDisabled: {
    opacity: 0.6,
    backgroundColor: '#f5f5f5',
  },
  paymentOptionContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  paymentInfo: {
    marginLeft: 15,
    flex: 1,
  },
  paymentLabel: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  paymentBalance: {
    fontSize: 14,
    color: '#8B4513',
    marginTop: 2,
  },
  paymentSubtext: {
    fontSize: 14,
    color: '#666',
    marginTop: 2,
  },
  paymentLabelDisabled: {
    color: '#999',
  },
  paymentSubtextDisabled: {
    color: '#ccc',
  },
  insufficientText: {
    fontSize: 12,
    color: '#ff3b30',
    marginTop: 5,
    marginLeft: 39,
  },
  paymentTip: {
    backgroundColor: '#FFF3E0',
    padding: 12,
    borderRadius: 8,
    flexDirection: 'row',
    marginHorizontal: 15,
    marginBottom: 10,
    borderLeftWidth: 3,
    borderLeftColor: '#FF9800',
  },
  paymentTipText: {
    flex: 1,
    marginLeft: 10,
    fontSize: 13,
    color: '#E65100',
    lineHeight: 18,
  },
  footer: {
    padding: 15,
    paddingBottom: 100,
  },
  placeOrderButton: {
    backgroundColor: '#8B4513',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
    borderRadius: 15,
  },
  placeOrderButtonDisabled: {
    backgroundColor: '#999',
  },
  placeOrderButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    marginRight: 10,
  },
  paymentOptionDisabled: {
    opacity: 0.6,
    backgroundColor: '#f5f5f5',
  },
  paymentLabelDisabled: {
    color: '#999',
  },
  paymentSubtextDisabled: {
    color: '#ccc',
  },
  // Payment Pending Modal styles
  paymentPendingOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  paymentPendingContent: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
  },
  paymentPendingIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#FFF8DC',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  paymentPendingTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 12,
    textAlign: 'center',
  },
  paymentPendingText: {
    fontSize: 14,
    color: '#666',
    lineHeight: 22,
    marginBottom: 24,
    textAlign: 'left',
  },
  checkPaymentButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#25D366',
    borderRadius: 12,
    padding: 16,
    width: '100%',
    marginBottom: 12,
  },
  checkPaymentButtonDisabled: {
    backgroundColor: '#999',
  },
  checkPaymentButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  paymentCheckMessage: {
    fontSize: 13,
    color: '#FF9800',
    textAlign: 'center',
    marginBottom: 16,
    fontStyle: 'italic',
  },
  checkingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  cancelPaymentButton: {
    padding: 12,
    width: '100%',
    alignItems: 'center',
  },
  cancelPaymentButtonText: {
    color: '#999',
    fontSize: 14,
  },
});
