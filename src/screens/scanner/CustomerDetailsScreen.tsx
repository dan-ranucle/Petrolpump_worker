/**
 * Customer & Discount Details Screen
 * Complete unified flow on the same page:
 * 1. Customer & Group Discount Details
 * 2. Fuel Amount Entry
 * 3. Discount Calculation
 * 4. Instant Redemption
 */
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Alert,
  BackHandler,
} from 'react-native';
import { useNavigation, useRoute, RouteProp, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';

import { Header } from '../../components/common/Header';
import { CustomerCard } from '../../components/customer/CustomerCard';
import { Button } from '../../components/common/Button';
import { Icon, IconName } from '../../components/common/Icon';
import { TransactionService } from '../../services/transactions/transactionService';
import { FuelType, PaymentMode } from '../../types/transaction';

import { RootStackParamList } from '../../types/navigation';

const FUEL_TYPES: { value: FuelType; label: string; icon: IconName }[] = [
  { value: 'Petrol', label: 'Petrol', icon: 'fuel' },
  { value: 'Diesel', label: 'Diesel', icon: 'droplet' },
  { value: 'CNG', label: 'CNG', icon: 'flame' },
];

const PAYMENT_MODES: { value: PaymentMode; label: string; icon: IconName }[] = [
  { value: 'Cash', label: 'Cash', icon: 'banknote' },
  { value: 'UPI', label: 'UPI', icon: 'smartphone' },
  { value: 'Card', label: 'Card', icon: 'credit-card' },
];

const getInitialFuelType = (preference?: string): FuelType => {
  if (!preference) return 'Petrol';
  const lower = preference.toLowerCase();
  if (lower.includes('diesel')) return 'Diesel';
  if (lower.includes('cng')) return 'CNG';
  return 'Petrol';
};

export const CustomerDetailsScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'CustomerDetails'>>();

  const { customer: initialCustomer, qrSessionId, discountPercentage: initialDiscount } = route.params;
  const [customer, setCustomer] = useState(initialCustomer);

  useEffect(() => {
    const fetchCustomerApi = async () => {
      try {
        const custId = initialCustomer.id || initialCustomer.customerId || initialCustomer.customId;
        if (custId) {
          const apiData = await TransactionService.getCustomerById(custId);
          if (apiData) {
            setCustomer(prev => ({
              ...prev,
              ...apiData,
              customerId: apiData.customId || apiData.customerId || apiData.displayId || prev.customerId,
              displayId: apiData.displayId || apiData.customId || apiData.customerId || prev.displayId,
              customId: apiData.customId || apiData.displayId || apiData.customerId || prev.customId,
            }));
          }
        }
      } catch (err) {
        console.log('[API DEBUG] getCustomerById error:', err);
      }
    };
    fetchCustomerApi();
  }, [initialCustomer]);

  const effectiveDiscount = Number(
    initialDiscount ??
    customer?.group?.discountPercentage ??
    (customer as any)?.group?.discountPercent ??
    (customer as any)?.discountPercentage ??
    (customer as any)?.discountPercent ??
    0
  );

  // --- Fuel Type, Payment Mode & Amount State ---
  const [fuelType, setFuelType] = useState<FuelType>(() =>
    getInitialFuelType(initialCustomer.fuelPreference)
  );
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Cash');
  const [fuelAmountText, setFuelAmountText] = useState('');
  const [amountError, setAmountError] = useState<string | null>(null);

  const handleGoBack = () => {
    Alert.alert(
      'Cancel Transaction?',
      'If you go back, the scanned customer data will be cleared and the transaction will be cancelled.',
      [
        { text: 'Keep Scanning', style: 'cancel' },
        { text: 'Cancel Transaction', style: 'destructive', onPress: () => navigation.goBack() }
      ]
    );
  };

  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        handleGoBack();
        return true;
      };

      BackHandler.addEventListener('hardwareBackPress', onBackPress);
      return () => BackHandler.removeEventListener('hardwareBackPress', onBackPress);
    }, [])
  );

  /**
   * Quick preset buttons for fuel amount
   */
  const handleSelectPreset = (amount: number) => {
    setFuelAmountText(amount.toString());
    setAmountError(null);
  };

  /**
   * Handle Fuel Amount change
   */
  const handleAmountChange = (text: string) => {
    // Only allow numbers and decimal point
    const cleaned = text.replace(/[^0-9.]/g, '');
    setFuelAmountText(cleaned);
    setAmountError(null);
  };

  /**
   * Calculate discount and final payable amounts
   */
  const handleCalculate = () => {
    const rawVal = parseFloat(fuelAmountText);

    if (isNaN(rawVal) || rawVal <= 0) {
      setAmountError('Please enter a valid fuel amount greater than ₹0');
      return;
    }

    if (rawVal > 100000) {
      setAmountError('Maximum single dispenser limit is ₹1,00,000');
      return;
    }

    setAmountError(null);
    const discountAmount = Number(((rawVal * effectiveDiscount) / 100).toFixed(2));
    const finalAmount = Number((rawVal - discountAmount).toFixed(2));

    navigation.navigate('TransactionConfirmation', {
      customer,
      qrSessionId,
      discountPercentage: effectiveDiscount,
      fuelAmount: rawVal,
      discountAmount,
      finalAmount,
      fuelType,
      paymentMode,
    });
  };



  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Header
        title="Customer Details"
        subtitle="Select Fuel, Mode & Amount"
        showBack
        onBackPress={handleGoBack}
        variant="dark"
      />

      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Verification Success Pill */}


        {/* Customer Information Card */}
        <CustomerCard customer={customer} />

        {/* ==================================================== */}
        {/* FUEL TYPE, PAYMENT MODE & AMOUNT */}
        {/* ==================================================== */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <View style={styles.sectionTitleBox}>
              <Text style={[typography.h3, styles.sectionTitle]}>Fuel & Payment Details</Text>
              <Text style={[typography.caption, styles.sectionSubtitle]}>
                Select fuel type, payment mode & meter amount
              </Text>
            </View>
          </View>

          <Text style={[typography.label, styles.inputLabel]}>
            Fuel Type
          </Text>
          <View style={styles.selectorRow}>
            {FUEL_TYPES.map((item) => {
              const isSelected = fuelType === item.value;
              return (
                <TouchableOpacity
                  key={item.value}
                  onPress={() => setFuelType(item.value)}
                  style={[
                    styles.selectorChip,
                    isSelected && styles.selectorChipActive,
                  ]}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                >
                  <Icon
                    name={item.icon}
                    size={16}
                    color={isSelected ? colors.accentDark : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.selectorChipText,
                      isSelected && styles.selectorChipTextActive,
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={[typography.label, styles.inputLabel]}>
            Payment Mode
          </Text>
          <View style={styles.selectorRow}>
            {PAYMENT_MODES.map((item) => {
              const isSelected = paymentMode === item.value;
              return (
                <TouchableOpacity
                  key={item.value}
                  onPress={() => setPaymentMode(item.value)}
                  style={[
                    styles.selectorChip,
                    isSelected && styles.selectorChipActive,
                  ]}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                >
                  <Icon
                    name={item.icon}
                    size={16}
                    color={isSelected ? colors.accentDark : colors.textSecondary}
                  />
                  <Text
                    style={[
                      styles.selectorChipText,
                      isSelected && styles.selectorChipTextActive,
                    ]}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={[typography.label, styles.inputLabel]}>
            Enter {fuelType} Amount (₹)
          </Text>

          <View style={[styles.amountInputRow, amountError ? styles.inputErrorBorder : null]}>
            <Text style={styles.currencySymbol}>₹</Text>
            <TextInput
              style={styles.amountInput}
              placeholder="1000"
              placeholderTextColor={colors.textMuted}
              value={fuelAmountText}
              onChangeText={handleAmountChange}
              keyboardType="decimal-pad"
            />
          </View>

          {amountError ? (
            <View style={styles.errorRow}>
              <Icon name="alert-circle" size={14} color={colors.danger} />
              <Text style={[typography.caption, styles.errorText]}>{amountError}</Text>
            </View>
          ) : null}

          {/* Quick Amount Presets */}
          <View style={styles.presetsRow}>
            {[500, 1000, 2000, 5000].map((amt) => (
              <TouchableOpacity
                key={amt}
                onPress={() => handleSelectPreset(amt)}
                style={[
                  styles.presetChip,
                  fuelAmountText === amt.toString() && styles.presetChipActive,
                ]}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.presetChipText,
                    fuelAmountText === amt.toString() && styles.presetChipTextActive,
                  ]}
                >
                  ₹{amt}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Button
            title="CALCULATE"
            onPress={handleCalculate}
            variant="accent"
            size="md"
            disabled={!fuelAmountText.trim()}
            leftIcon="percent"
            style={styles.calculateBtn}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    padding: spacing.lg,
    paddingBottom: spacing.xxxl,
  },
  verifiedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.successLight,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.success,
  },
  verifiedTexts: {
    marginLeft: spacing.sm,
    flex: 1,
  },
  verifiedTitle: {
    color: colors.successDark,
  },
  verifiedSubtitle: {
    color: colors.successDark,
    marginTop: 1,
  },
  sectionCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    marginTop: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    ...shadows.sm,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  sectionTitleBox: {
    flex: 1,
  },
  sectionTitle: {
    color: colors.textPrimary,
  },
  sectionSubtitle: {
    color: colors.textSecondary,
    marginTop: 1,
  },
  inputLabel: {
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  selectorRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  selectorChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.xs,
    backgroundColor: colors.borderLight,
    borderRadius: borderRadius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  selectorChipActive: {
    backgroundColor: colors.accentSubtle,
    borderColor: colors.accent,
  },
  selectorChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  selectorChipTextActive: {
    color: colors.accentDark,
    fontWeight: '800',
  },
  inputErrorBorder: {
    borderColor: colors.danger,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  errorText: {
    color: colors.danger,
    marginLeft: spacing.xs,
  },
  amountInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceDark,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: borderRadius.lg,
    paddingHorizontal: spacing.lg,
  },
  currencySymbol: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.accent,
    marginRight: spacing.sm,
  },
  amountInput: {
    flex: 1,
    paddingVertical: spacing.md,
    fontSize: 24,
    fontWeight: '800',
    color: colors.textInverse,
  },
  presetsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  presetChip: {
    flex: 1,
    paddingVertical: spacing.sm,
    backgroundColor: colors.borderLight,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  presetChipActive: {
    backgroundColor: colors.accentSubtle,
    borderColor: colors.accent,
  },
  presetChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  presetChipTextActive: {
    color: colors.accentDark,
    fontWeight: '800',
  },
  calculateBtn: {
    marginTop: spacing.xs,
  },
  breakdownCard: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    marginTop: spacing.md,
    borderWidth: 2,
    borderColor: colors.accent,
    ...shadows.md,
  },
  breakdownHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  breakdownTitle: {
    color: colors.textPrimary,
    marginLeft: spacing.xs,
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderLight,
    marginVertical: spacing.sm,
  },
  calcRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 4,
  },
  calcLabel: {
    color: colors.textSecondary,
  },
  calcValue: {
    color: colors.textPrimary,
    fontWeight: '600',
  },
  discountLabel: {
    color: colors.accentDark,
  },
  discountValue: {
    color: colors.accentDark,
    fontWeight: '700',
  },
  finalAmountRow: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.md,
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
  },
  finalLabel: {
    color: colors.textPrimary,
  },
  finalSub: {
    color: colors.textMuted,
  },
  finalValue: {
    color: colors.successDark,
    fontWeight: '800',
    fontSize: 26,
  },
  redeemBtn: {
    ...shadows.glowAmber,
  },
});

export default CustomerDetailsScreen;
