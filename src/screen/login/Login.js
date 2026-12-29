import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { loginStyles } from '../../style/loginStyles';
import { loginUser, initAuth, getToken } from '../../api/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTheme } from '../../theme/ThemeContext';

export default function Login({ navigation }) {
  const { colors } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const checkExisting = async () => {
      await initAuth();
      const token = await getToken();
      const userData = await AsyncStorage.getItem('userData');
      if (token && userData) {
        navigation.reset({ index: 0, routes: [{ name: 'MainApp' }] });
      }
    };
    checkExisting();
  }, []);

  const handleLogin = async () => {
    // Clear previous errors
    setError('');
    
    if (!email.trim() || !password) {
      setError('Please enter your email and password');
      return;
    }

    try {
      setLoading(true);
      
      await loginUser({ email: email.trim(), password });
      navigation.reset({ index: 0, routes: [{ name: 'MainApp' }] });
    } catch (error) {
      // More detailed error handling
      if (error.message === 'Invalid credentials') {
        setError('Incorrect email or password. Please try again.');
      } else if (error.message && error.message.includes('Network')) {
        setError('Network error. Please check your internet connection.');
      } else {
        setError(error.message || 'Login failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const renderInput = () => (
    <TextInput
      style={[loginStyles.input, { backgroundColor: colors.input, borderColor: colors.inputBorder, color: colors.text }]}
      placeholder="Email"
      placeholderTextColor={colors.inputPlaceholder}
      value={email}
      onChangeText={setEmail}
      keyboardType="email-address"
      autoCapitalize="none"
      autoComplete="email"
      textContentType="emailAddress"
    />
  );

  return (
    <KeyboardAvoidingView
      style={[loginStyles.container, { backgroundColor: colors.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={[loginStyles.topSection, { backgroundColor: colors.background }]}>
         <Image
          source={require('../../assets/logo.jpg')}
          style={loginStyles.logo}
        />
      </View>

      <View style={[loginStyles.bottomSection, { backgroundColor: colors.surface }]}>
        <Text style={[loginStyles.title, { color: colors.text }]}>Welcome Back!</Text>


        <View style={loginStyles.inputContainer}>
          {renderInput()}

          
          <TextInput
            style={[loginStyles.input, { backgroundColor: colors.input, borderColor: colors.inputBorder, color: colors.text }]}
            placeholder="Password"
            placeholderTextColor={colors.inputPlaceholder}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoCapitalize="none"
            textContentType="password"
            onSubmitEditing={handleLogin}
          />
          {error ? <Text style={[loginStyles.errorText, { color: colors.error }]}>{error}</Text> : null}
        </View>

        <TouchableOpacity
          style={[loginStyles.button, { backgroundColor: colors.primary }]}
          onPress={handleLogin}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={[loginStyles.buttonText, { color: '#fff' }]}>Log In</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity onPress={() => navigation.navigate('ForgotPassword')}>
          <Text style={[loginStyles.forgotPasswordText, { color: colors.primary }]}>Forgot Password?</Text>
        </TouchableOpacity>

        </View>

        <View style={loginStyles.footer}>
          <Text style={[loginStyles.footerText, { color: colors.text }]}>Don't have an account?</Text>
          <TouchableOpacity onPress={() => navigation.navigate('Register')}>
            <Text style={[loginStyles.footerLink, { color: colors.primary }]}>Sign Up</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
  );
} 