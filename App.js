import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { navigationRef } from './src/navigation/navigationRef';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

// Import theme
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';

import Splash from './src/screen/splash';
import Login from './src/screen/login/Login';
import Register from './src/screen/login/Register';
import TabNavigator from './src/navigation/TabNavigator';
import ChestBackWorkout from './src/screen/workouts/ChestBackWorkout';
import ArmsWorkout from './src/screen/workouts/armsWorkout';
import LegsWorkout from './src/screen/workouts/legsWorkout';
import PlankChallenge from './src/screen/challenges/PlankChallenge';
import CyclingChallenge from './src/screen/challenges/CyclingChallenge';
import SwimChallenge from './src/screen/challenges/SwimChallenge';
import ForgotPassword from './src/screen/login/ForgotPassword';
import KetoDiet from './src/screen/diets/KetoDiet';
import SprintChallenge from './src/screen/challenges/SprintChallange';
import ShouldersWorkout from './src/screen/workouts/shouldersWorkout';
import AtkinsDiet from './src/screen/diets/AtkinsDiet';
import IntermittentFastingDiet from './src/screen/diets/IntermittentFastingDiet';
import HighProteinDiet from './src/screen/diets/HighProteinDiet';
import MediterraneanDiet from './src/screen/diets/MediterraneanDiet';
import VeganDiet from './src/screen/diets/VeganDiet';
import VegetarianDiet from './src/screen/diets/VegetarianDiet';
import BodyMeasurementScreen from './src/screen/BodyMeasurementScreen';
import AchievementsPage from './src/screen/AchievementsPage';
import SettingsPage from './src/screen/SettingsPage';
import ProgramPlayer from './src/screen/workouts/ProgramPlayer';
import { initAuth } from './src/api/auth';

const Stack = createNativeStackNavigator();

function ThemedApp() {
  const { colors, isDarkMode } = useTheme();

  // Restore the saved login and install the "session expired -> Login" handler.
  // The Splash screen then decides whether to open the app or the Login screen.
  useEffect(() => {
    initAuth();
  }, []);

  return (
    <NavigationContainer ref={navigationRef}>
      <StatusBar style={isDarkMode ? 'light' : 'dark'} />
      <Stack.Navigator
        initialRouteName="Splash"
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background }
        }}
      >
        <Stack.Screen name="Splash" component={Splash} />
        <Stack.Screen name="Login" component={Login} />
        <Stack.Screen name="Register" component={Register} />
        <Stack.Screen name="ForgotPassword" component={ForgotPassword} />
        <Stack.Screen 
          name="MainApp" 
          component={TabNavigator} 
          options={{ 
            headerShown: false,
            gestureEnabled: false,
          }}
        />
        <Stack.Screen name="ChestBackWorkout" component={ChestBackWorkout} />
        <Stack.Screen name="ArmsWorkout" component={ArmsWorkout} />
        <Stack.Screen name="LegsWorkout" component={LegsWorkout} />
        <Stack.Screen name="PlankChallenge" component={PlankChallenge} />
        <Stack.Screen name="CyclingChallenge" component={CyclingChallenge} />
        <Stack.Screen name="SwimChallenge" component={SwimChallenge}/>
        <Stack.Screen name="SprintChallenge" component={SprintChallenge} />
        <Stack.Screen name="KetoDiet" component={KetoDiet} />
        <Stack.Screen name="ShouldersWorkout" component={ShouldersWorkout}/>
        <Stack.Screen name="AtkinsDiet" component={AtkinsDiet} />
        <Stack.Screen name="IntermittentFastingDiet" component={IntermittentFastingDiet} />
        <Stack.Screen name="HighProteinDiet" component={HighProteinDiet} />
        <Stack.Screen name="MediterraneanDiet" component={MediterraneanDiet} />
        <Stack.Screen name="VeganDiet" component={VeganDiet} />
        <Stack.Screen name="VegetarianDiet" component={VegetarianDiet} />
        <Stack.Screen name="BodyMeasurementsScreen" component={BodyMeasurementScreen} />
        <Stack.Screen name="AchievementsPage" component={AchievementsPage} />
        <Stack.Screen name="SettingsPage" component={SettingsPage} />
        <Stack.Screen name="ProgramPlayer" component={ProgramPlayer} options={{ gestureEnabled: false, animation: 'slide_from_bottom' }} />

        
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ThemedApp />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
