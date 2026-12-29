import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Image,
  Linking,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { loginStyles } from '../../style/loginStyles';
import { registerUser, loginUser } from '../../api/auth';
import { PRIVACY_URL, TERMS_URL } from '../../api/config';

export default function Register({ navigation }) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const handleChange = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
    setError(''); // Clear error when user types
  };

  const handleRegister = async () => {
    // Basic validation
    if (!formData.name || !formData.email || !formData.password || !formData.confirmPassword) {
      setError('Please fill in all fields');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      setError('Please enter a valid email address');
      return;
    }
    if (formData.password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    if (!acceptedTerms) {
      setError('Please agree to the Terms of Use and Privacy Policy');
      return;
    }

    try {
      setLoading(true);
      
      // Call API to register user
      const email = formData.email.trim();
      await registerUser({
        name: formData.name.trim(),
        email,
        password: formData.password,
        accepted_terms: true
      });

      // Sign the new user straight in
      try {
        await loginUser({ email, password: formData.password });
        navigation.reset({ index: 0, routes: [{ name: 'MainApp' }] });
      } catch {
        Alert.alert('Account created', 'Your account is ready. Please log in.', [
          { text: 'Log In', onPress: () => navigation.navigate('Login') }
        ]);
      }

    } catch (error) {
      // More detailed error handling
      if (error.message === 'Email already in use') {
        setError('This email is already registered. Please use a different email or login.');
      } else if (error.message && error.message.includes('Network')) {
        setError('Network error. Please check your internet connection.');
      } else {
        setError(error.message || 'Registration failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView 
      style={loginStyles.Registercontainer}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView 
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={loginStyles.registertopSection}>
          <Image
            source={require('../../assets/logo.jpg')}
            style={loginStyles.logo}
          />
        </View>
        <View style={loginStyles.bottomSection}>
          <Text style={loginStyles.title}>Create Account</Text>

          <View style={loginStyles.inputContainer}>
            <TextInput
              style={loginStyles.input}
              placeholder="Full Name"
              placeholderTextColor="rgba(255,255,255,0.5)"
              value={formData.name}
              onChangeText={(value) => handleChange('name', value)}
              autoCapitalize="words"
            />
            <TextInput
              style={loginStyles.input}
              placeholder="Email"
              placeholderTextColor="rgba(255,255,255,0.5)"
              value={formData.email}
              onChangeText={(value) => handleChange('email', value)}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
            />
            <TextInput
              style={loginStyles.input}
              placeholder="Password (8+ characters)"
              placeholderTextColor="rgba(255,255,255,0.5)"
              value={formData.password}
              onChangeText={(value) => handleChange('password', value)}
              secureTextEntry
              autoCapitalize="none"
            />
            <TextInput
              style={loginStyles.input}
              placeholder="Confirm Password"
              placeholderTextColor="rgba(255,255,255,0.5)"
              value={formData.confirmPassword}
              onChangeText={(value) => handleChange('confirmPassword', value)}
              secureTextEntry
              autoCapitalize="none"
            />
            <TouchableOpacity
              style={{ flexDirection: 'row', alignItems: 'flex-start', marginTop: 4, marginBottom: 8 }}
              onPress={() => { setAcceptedTerms(!acceptedTerms); setError(''); }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: acceptedTerms }}
            >
              <Ionicons
                name={acceptedTerms ? 'checkbox' : 'square-outline'}
                size={22}
                color={acceptedTerms ? '#E53935' : 'rgba(255,255,255,0.7)'}
              />
              <Text style={{ color: 'rgba(255,255,255,0.8)', marginLeft: 10, flex: 1, lineHeight: 20 }}>
                I agree to the{' '}
                <Text style={{ color: '#E53935', fontWeight: '600' }} onPress={() => Linking.openURL(TERMS_URL)}>Terms of Use</Text>
                {' '}and{' '}
                <Text style={{ color: '#E53935', fontWeight: '600' }} onPress={() => Linking.openURL(PRIVACY_URL)}>Privacy Policy</Text>
                , including zero tolerance for abusive content. I am at least 13 years old.
              </Text>
            </TouchableOpacity>
            {error ? <Text style={loginStyles.errorText}>{error}</Text> : null}
          </View>

          <TouchableOpacity
            style={loginStyles.button}
            onPress={handleRegister}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={loginStyles.buttonText}>Sign Up</Text>
            )}
          </TouchableOpacity>

          <View style={loginStyles.footer}>
            <Text style={loginStyles.registerfooterText}>Already have an account?</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Login')}>
              <Text style={loginStyles.registerfooterLink}>Login</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
} 