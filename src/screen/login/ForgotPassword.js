import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
} from 'react-native';
import { loginStyles } from '../../style/loginStyles';
import { Ionicons } from '@expo/vector-icons';
import { forgotPassword, resetPassword } from '../../api/auth';

// Two steps: (1) email a 6-digit code, (2) enter the code and a new password
export default function ForgotPassword({ navigation }) {
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const sendCode = async () => {
    setError('');
    setMessage('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await forgotPassword(email.trim());
      setMessage(res.message || 'If an account exists for that email, we sent a 6-digit code.');
      setStep('code');
    } catch (err) {
      setError(err.message || 'Failed to send the reset code.');
    } finally {
      setLoading(false);
    }
  };

  const submitReset = async () => {
    setError('');
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit code from the email.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Your new password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await resetPassword(email.trim(), code.trim(), newPassword);
      Alert.alert('Password reset', res.message || 'You can now log in with your new password.', [
        { text: 'Log In', onPress: () => navigation.navigate('Login') },
      ]);
    } catch (err) {
      setError(err.message || 'Failed to reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={loginStyles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <TouchableOpacity
          style={{ position: 'absolute', top: 50, left: 20, zIndex: 1 }}
          onPress={() => (step === 'code' ? setStep('email') : navigation.goBack())}
          accessibilityLabel="Back"
        >
          <Ionicons name="arrow-back" size={28} color="#fff" />
        </TouchableOpacity>
        <View style={loginStyles.topSection}>
          <Text style={loginStyles.title}>Reset Password</Text>
          <Text style={{ color: 'rgba(255,255,255,0.7)', marginTop: 10, textAlign: 'center', paddingHorizontal: 20 }}>
            {step === 'email'
              ? "Enter your account's email address and we'll send you a 6-digit code."
              : `Enter the code we sent to ${email.trim()} and choose a new password.`}
          </Text>
        </View>
        <View style={loginStyles.bottomSection}>
          <View style={loginStyles.inputContainer}>
            {step === 'email' ? (
              <TextInput
                style={loginStyles.input}
                placeholder="Email"
                placeholderTextColor="rgba(255,255,255,0.5)"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
              />
            ) : (
              <>
                <TextInput
                  style={loginStyles.input}
                  placeholder="6-digit code"
                  placeholderTextColor="rgba(255,255,255,0.5)"
                  value={code}
                  onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  autoComplete="one-time-code"
                />
                <TextInput
                  style={loginStyles.input}
                  placeholder="New password (8+ characters)"
                  placeholderTextColor="rgba(255,255,255,0.5)"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  textContentType="newPassword"
                />
                <TextInput
                  style={loginStyles.input}
                  placeholder="Confirm new password"
                  placeholderTextColor="rgba(255,255,255,0.5)"
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  secureTextEntry
                  autoCapitalize="none"
                  textContentType="newPassword"
                />
              </>
            )}
            {error ? <Text style={loginStyles.errorText}>{error}</Text> : null}
            {message && step === 'code' ? <Text style={[loginStyles.errorText, { color: '#44bd32' }]}>{message}</Text> : null}
          </View>

          <TouchableOpacity style={loginStyles.button} onPress={step === 'email' ? sendCode : submitReset} disabled={loading}>
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={loginStyles.buttonText}>{step === 'email' ? 'Send Code' : 'Reset Password'}</Text>
            )}
          </TouchableOpacity>

          {step === 'code' && (
            <TouchableOpacity onPress={sendCode} disabled={loading} style={{ alignItems: 'center', marginTop: 16 }}>
              <Text style={{ color: 'rgba(255,255,255,0.8)' }}>Didn't get it? Send a new code</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
