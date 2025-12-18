import { supabase } from './supabase';
import { Database } from './database.types';

type IntegrationCredential = Database['public']['Tables']['integration_credentials']['Row'];

export async function getValidAccessToken(
  credential: IntegrationCredential
): Promise<string | null> {
  if (!credential.access_token) {
    return null;
  }

  if (!credential.token_expiry) {
    return credential.access_token;
  }

  const expiryTime = new Date(credential.token_expiry).getTime();
  const now = Date.now();
  const bufferTime = 5 * 60 * 1000;

  if (expiryTime - now > bufferTime) {
    return credential.access_token;
  }

  if (!credential.refresh_token) {
    return null;
  }

  const newToken = await refreshGoogleToken(credential);
  return newToken;
}

async function refreshGoogleToken(
  credential: IntegrationCredential
): Promise<string | null> {
  try {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    const clientSecret = import.meta.env.VITE_GOOGLE_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      console.error('Missing Google OAuth credentials');
      return null;
    }

    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: credential.refresh_token!,
        grant_type: 'refresh_token',
      }),
    });

    if (!response.ok) {
      console.error('Failed to refresh token:', await response.text());
      return null;
    }

    const data = await response.json();
    const { access_token, expires_in } = data;

    const tokenExpiry = new Date(Date.now() + expires_in * 1000).toISOString();

    await supabase
      .from('integration_credentials')
      .update({
        access_token,
        token_expiry: tokenExpiry,
        updated_at: new Date().toISOString(),
      })
      .eq('id', credential.id);

    return access_token;
  } catch (error) {
    console.error('Error refreshing token:', error);
    return null;
  }
}

export async function isTokenValid(credential: IntegrationCredential): Promise<boolean> {
  if (!credential.token_expiry) {
    return !!credential.access_token;
  }

  const expiryTime = new Date(credential.token_expiry).getTime();
  const now = Date.now();

  return expiryTime > now;
}
