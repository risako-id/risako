import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const storeId = searchParams.get('store_id');
  
  if (!storeId) {
    return NextResponse.json(
      { error: 'store_id diperlukan' },
      { status: 400 }
    );
  }

  const appKey = process.env.TIKTOK_APP_KEY;
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000';
  
  if (!appKey) {
    return NextResponse.json(
      { error: 'TIKTOK_APP_KEY belum diset' },
      { status: 500 }
    );
  }

  // Generate OAuth URL
  const redirectUri = `${baseUrl}/api/auth/tiktok/callback`;
  const state = storeId; // store_id dibawa via state parameter
  
  // Format standar OAuth TikTok (sesuaikan jika salah)
  const authUrl = new URL('https://auth.tiktok-shops.com/oauth/authorize');
  authUrl.searchParams.append('app_key', appKey);
  authUrl.searchParams.append('state', state);
  authUrl.searchParams.append('redirect_uri', redirectUri);
  
  return NextResponse.redirect(authUrl.toString());
}
