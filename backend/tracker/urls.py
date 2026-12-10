"""
╔══════════════════════════════════════════════════════════════════════════════════╗
║          EXPENSE TRACKER — EXPENSE TRACKER  |  urls.py  |  Production v3.0         ║
║          Complete URL Configuration matching views.py v3.0                      ║
╚══════════════════════════════════════════════════════════════════════════════════╝
"""

from django.urls import path
from . import views
from .views import RegisterAPIView 




urlpatterns = [

    # ══════════════════════════════════════════════════════════════════════
    # DASHBOARD & STATIC PAGES
    # ══════════════════════════════════════════════════════════════════════
    path('', views.landing_view, name='landing'),
    path('dashboard/', views.dashboard, name='dashboard'),
    path('about/', views.about_view, name='about'),
    path('features/', views.features_view, name='features'),
    path('privacy/', views.privacy_view, name='privacy'),
    path('terms/', views.terms_view, name='terms'),
    path('delete-account/', views.delete_account_view, name='delete_account'),
    path('contact/', views.contact_view, name='contact'),
    path('robots.txt', views.robots_txt, name='robots_txt'),
    path('sitemap.xml', views.sitemap_xml, name='sitemap_xml'),

    # ══════════════════════════════════════════════════════════════════════
    # AUTHENTICATION
    # Custom views from views.py (Hinglish messages + proper redirects)
    # ══════════════════════════════════════════════════════════════════════
    path('login/', views.user_login, name='login'),
    path('forgot-password/', views.forgot_password, name='forgot_password'),
    path('logout/',   views.user_logout, name='logout'),
    path('register/', views.register,    name='register'),

    # ══════════════════════════════════════════════════════════════════════
    # EXPENSE CRUD
    # ══════════════════════════════════════════════════════════════════════
    path('add/',                  views.add_expense,      name='add_expense'),
    path('edit/<int:pk>/',        views.edit_expense,     name='edit_expense'),
    path('delete/<int:pk>/',      views.delete_expense,   name='delete_expense'),
    path('bulk-delete/',          views.bulk_delete_expenses, name='bulk_delete_expenses'),

    # ══════════════════════════════════════════════════════════════════════
    # EXPORT
    # Supports ?format=csv|json  &  ?filter=week|month|all
    # Optional: ?start=YYYY-MM-DD & ?end=YYYY-MM-DD
    # ══════════════════════════════════════════════════════════════════════
    path('export/', views.export_expenses, name='export_expenses'),

    # ══════════════════════════════════════════════════════════════════════
    # SUBSCRIPTIONS
    # ══════════════════════════════════════════════════════════════════════
    path('add-sub/',                   views.add_subscription,    name='add_subscription'),
    path('delete-sub/<int:pk>/',       views.delete_subscription, name='delete_subscription'),

    # ══════════════════════════════════════════════════════════════════════
    # VOICE EXPENSE
    # POST { "text": "aaj zomato pe 450 kharch kiya" }
    # ══════════════════════════════════════════════════════════════════════
    path('api/voice-expense/',         views.voice_expense,       name='voice_expense'),

    # ══════════════════════════════════════════════════════════════════════
    # AI ENDPOINTS
    # ══════════════════════════════════════════════════════════════════════

    # AI Chat — ExpenseTracker bot
    # POST { "message": "...", "history": [...] }
    path('ai_chat/',                   views.ai_chat,             name='ai_chat'),

    # Category Insight — GET ?category=food&period=month
    path('api/category-insight/',      views.api_category_insight, name='api_category_insight'),

    # AI Impulse Buy Simulator — "Can I Afford This?"
    # POST { "amount": 1500, "item_name": "Headphones", "category": "shopping" }
    path('api/affordability-simulator/', views.api_affordability_simulator, name='api_affordability_simulator'),

    # ══════════════════════════════════════════════════════════════════════
    # ANALYTICS APIs
    # ══════════════════════════════════════════════════════════════════════

    # Full analytics — GET ?period=week|month|quarter|year
    path('api/analytics/',             views.api_analytics,        name='api_analytics'),

    # 52-week spending heatmap data
    path('api/heatmap/',               views.api_heatmap,          name='api_heatmap'),

    # Anomaly alerts — spending spikes, budget exceeded, projections
    path('api/anomalies/',             views.api_anomalies,        name='api_anomalies'),

    # Quick summary stats for dashboard widgets (lightweight, no AI)
    path('api/summary-stats/',         views.api_summary_stats,    name='api_summary_stats'),
    
    # Safe-to-Spend dynamic daily allowance
    path('api/safe-to-spend/',         views.api_safe_to_spend,    name='api_safe_to_spend'),
    
    # Month-End Cashflow & Runway Burn-Rate Forecast
    path('api/month-end-forecast/',    views.api_month_end_forecast, name='api_month_end_forecast'),
    
    # Phase 9.1: Daily Budget ('Aaj ka budget')
    path('api/daily-budget/',          views.api_daily_budget,     name='api_daily_budget'),

    # Phase 9.3: Auto-Capture & Bank Sync Ingestion
    path('api/auto-expense/',          views.api_auto_expense,     name='api_auto_expense'),
    path('api/auto-expense/review/',   views.api_auto_expense_review, name='api_auto_expense_review'),

    # Phase 9.8: Notification & Budget Settings
    path('api/notification-settings/', views.api_notification_settings, name='api_notification_settings'),
    path('api/alerts/live-feed/',      views.api_web_alerts_feed,       name='api_web_alerts_feed'),
    path('api/alerts/test/',           views.api_test_web_alert,        name='api_test_web_alert'),

    # Phase 9.6: "Where Did My Money Go" Breakdown & Recurring Subscriptions
    path('api/money-breakdown/',       views.api_money_breakdown,       name='api_money_breakdown'),
    
    # Custom history for any month
    path('api/transactions-history/',  views.api_transactions_history, name='api_transactions_history'),

    # All subscriptions as JSON (GET / POST / DELETE) & delete endpoint
    path('api/subscriptions/',                  views.api_subscriptions,        name='api_subscriptions'),
    path('api/subscriptions/<int:pk>/delete/',  views.api_delete_subscription, name='api_delete_subscription'),

    # Savings projection — GET ?goal=50000
    path('api/savings-projection/',    views.api_savings_projection, name='api_savings_projection'),

    # ══════════════════════════════════════════════════════════════════════
    # MOBILE / PWA APIs
    # ══════════════════════════════════════════════════════════════════════

    # Quick add expense via JSON (for mobile / PWA)
    # POST { "amount": 150, "category": "food", "date": "2025-05-01" }
    path('api/dashboard-all/',         views.api_dashboard_all,   name='api_dashboard_all'),
    path('api/quick-add/',             views.api_quick_add,        name='api_quick_add'),
    path('api/edit-expense/<int:pk>/', views.api_edit_expense,     name='api_edit_expense'),
    path('api/delete-expense/<int:pk>/', views.api_delete_expense, name='api_delete_expense'),
    path('api/expenses/<int:pk>/restore/', views.api_restore_expense, name='api_restore_expense'),

    # User profile + lifetime stats
    path('api/profile/',               views.api_user_profile,     name='api_user_profile'),
    path('profile/',                   views.api_user_profile,     name='api_user_profile_compat'),
    path('feedback/',                  views.api_submit_feedback,  name='api_feedback_compat'),
    path('dashboard-all/',             views.api_dashboard_all,    name='api_dashboard_all_compat'),
    path('quick-add/',                 views.api_quick_add,        name='api_quick_add_compat'),
    path('edit-expense/<int:pk>/',     views.api_edit_expense,     name='api_edit_expense_compat'),
    path('delete-expense/<int:pk>/',   views.api_delete_expense,   name='api_delete_expense_compat'),
    path('savings-goals/',             views.api_savings_goals,    name='api_savings_goals_compat'),
    path('savings-goals/add/',         views.api_add_goal,         name='api_add_goal_compat'),
    path('savings-goals/<int:pk>/update/', views.api_update_goal,  name='api_update_goal_compat'),
    path('savings-goals/<int:pk>/delete/', views.api_delete_goal,  name='api_delete_goal_compat'),
    path('subscriptions/',             views.api_subscriptions,    name='api_subscriptions_compat'),
    path('notes/',                     views.api_notes,            name='api_notes_compat'),
    path('notes/<int:pk>/delete/',     views.api_delete_note,      name='api_delete_note_compat'),
    path('summary-stats/',             views.api_summary_stats,    name='api_summary_stats_compat'),
    path('monthly-comparison/',        views.api_monthly_comparison, name='api_monthly_comparison_compat'),
    path('anomalies/',                 views.api_anomalies,        name='api_anomalies_compat'),
    path('daily-tip/',                 views.api_daily_tip,        name='api_daily_tip_compat'),
    path('daily-budget/',              views.api_daily_budget,     name='api_daily_budget_compat'),
    path('api/profile/upload-photo/',  views.api_upload_profile_photo, name='api_upload_profile_photo'),
    path('api/update-fcm-token/',      views.api_update_fcm_token, name='api_update_fcm_token'),

    # ══════════════════════════════════════════════════════════════════════
    # HEALTH CHECK (no auth required — for uptime monitoring)
    # ══════════════════════════════════════════════════════════════════════
    path('health/',                    views.health_check,         name='health_check'),
    path('ready/',                     views.health_check,         name='ready_check'),
    path('health/live/',               views.health_live,          name='health_live'),
    path('qr/',                        views.bot_qr_proxy,         name='bot_qr_proxy'),
    path('api/check-updates/', views.check_updates, name='check_updates'),
    path('api/habit-warnings/', views.habit_warnings, name='habit_warnings'),
    path('api/register/', RegisterAPIView.as_view(), name='api_register'),
    path('api/login/', views.CustomAuthToken.as_view(), name='api_login'),
    path('api/auth/login/', views.CustomAuthToken.as_view(), name='api_auth_login'),
    path('api/auth/google/', views.api_google_login, name='api_google_login'),
    path('api/logout/', views.api_logout, name='api_logout'),
    path('api/auth/delete-account/', views.api_delete_account, name='api_delete_account'),
    path('api/auth/send-delete-account-otp/', views.api_send_delete_account_otp, name='api_send_delete_account_otp'),
    path('api/auth/change-password/', views.api_change_password, name='api_change_password'),
    path('api/auth/change-phone/', views.api_change_phone, name='api_change_phone'),
    path('api/auth/sessions/', views.api_list_sessions, name='api_list_sessions'),
    path('api/auth/sessions/<int:pk>/revoke/', views.api_revoke_session, name='api_revoke_session'),
    path('api/auth/logout-all/', views.api_logout_all, name='api_logout_all'),
    
    # ─── OTP, Password Recovery & Email Verification ───
    path('api/auth/send-otp/', views.api_send_otp, name='api_send_otp'),
    path('api/auth/login-otp/', views.api_login_otp, name='api_login_otp'),
    path('api/auth/complete-google-profile/', views.api_complete_google_profile, name='api_complete_google_profile'),
    path('api/auth/verify-otp/', views.api_verify_otp, name='api_verify_otp'),
    path('api/auth/reset-password/', views.api_reset_password, name='api_reset_password'),
    path('api/auth/send-email-verification/', views.api_send_email_verification, name='api_send_email_verification'),
    path('api/auth/verify-email/', views.api_verify_email_otp, name='api_verify_email_otp'),
    path('api/auth/debug-email/', views.api_debug_email, name='api_debug_email'),

    # ─── Analytics & Error Tracking ───
    path('api/analytics/track/', views.api_track_analytics, name='api_track_analytics'),
    path('api/analytics/log-error/', views.api_log_error, name='api_log_error'),

    # ─── Database Backups ───
    path('api/admin/trigger-backup/', views.api_trigger_backup, name='api_trigger_backup'),
    path('api/admin/backups/', views.api_list_backups, name='api_list_backups'),

    path('api/whatsapp-summary/', views.whatsapp_summary, name='whatsapp_summary'),
    path('api/latest-update-time/', views.get_latest_update_time, name='get_latest_update_time'),
    path('api/wa-link-status/', views.wa_link_status, name='wa_link_status'),
    path('api/generate-wa-link-code/', views.generate_wa_link_code, name='generate_wa_link_code'),
    path('download/', views.download_apk, name='download'),
    path('download-apk/', views.download_apk, name='download_apk'),
    path('static/downloads/ExpenseTracker.apk', views.download_apk, name='static_download_apk'),
    path('downloads/ExpenseTracker.apk', views.download_apk, name='downloads_apk'),
    path('api/app-version/', views.get_app_version, name='app_version'),

    # ══════════════════════════════════════════════════════════════════════
    # FEATURE 1: MONTHLY COMPARISON
    # ══════════════════════════════════════════════════════════════════════
    path('api/monthly-comparison/',     views.api_monthly_comparison, name='api_monthly_comparison'),

    # ══════════════════════════════════════════════════════════════════════
    # FEATURE 2: SAVINGS GOALS
    # ══════════════════════════════════════════════════════════════════════
    path('api/savings-goals/',              views.api_savings_goals,  name='api_savings_goals'),
    path('api/savings-goals/add/',          views.api_add_goal,       name='api_add_goal'),
    path('api/savings-goals/<int:pk>/update/', views.api_update_goal, name='api_update_goal'),
    path('api/savings-goals/<int:pk>/delete/', views.api_delete_goal, name='api_delete_goal'),

    # ══════════════════════════════════════════════════════════════════════
    # FEATURE 3: DAILY MONEY TIP
    # ══════════════════════════════════════════════════════════════════════
    path('api/daily-tip/',              views.api_daily_tip,           name='api_daily_tip'),
    path('api/trigger-daily-tips/',     views.api_trigger_daily_tips,  name='api_trigger_daily_tips'),
    path('api/confirm-tip-sent/',       views.api_confirm_tip_sent,    name='api_confirm_tip_sent'),
    path('api/admin-trigger-night-tips/', views.api_admin_trigger_night_tips, name='api_admin_trigger_night_tips'),

    # ══════════════════════════════════════════════════════════════════════
    # FEATURE: AI NOTEPAD
    # ══════════════════════════════════════════════════════════════════════
    path('api/notes/',                  views.api_notes,               name='api_notes'),
    path('api/notes/<int:pk>/delete/',  views.api_delete_note,         name='api_delete_note'),


    # ══════════════════════════════════════════════════════════════════════
    # FEATURE 5: EXPENSE SPLIT
    # ══════════════════════════════════════════════════════════════════════
    path('api/splits/',                         views.api_split_groups,       name='api_split_groups'),
    path('api/splits/create/',                  views.api_create_split,       name='api_create_split'),
    path('api/splits/estimate/',                views.api_split_estimate,     name='api_split_estimate'),
    path('api/splits/<int:pk>/add-expense/',    views.api_add_split_expense,  name='api_add_split_expense'),
    path('api/splits/<int:pk>/summary/',        views.api_split_summary,      name='api_split_summary'),
    path('api/splits/<int:pk>/settle/',         views.api_settle_split,       name='api_settle_split'),
    path('api/splits/<int:pk>/delete/',         views.api_delete_split,       name='api_delete_split'),
    path('api/splits/<int:pk>/delete-expense/<int:expense_id>/', views.api_delete_split_expense, name='api_delete_split_expense'),

    # Public 1-Click Web Split Links (Zero Login)
    path('split/<str:share_token>/', views.public_split_page, name='public_split_page'),
    path('splits/', views.my_splits_view, name='my_splits_view'),
    path('api/public-split/<str:share_token>/', views.api_public_split_data, name='api_public_split_data'),
    path('api/public-split/<str:share_token>/add/', views.api_public_add_expense, name='api_public_add_expense'),
    path('api/public-split/<str:share_token>/settle/', views.api_public_settle_payment, name='api_public_settle_payment'),
    path('api/public-split/<str:share_token>/toggle-settle/', views.api_public_toggle_group_settled, name='api_public_toggle_group_settled'),

    # ══════════════════════════════════════════════════════════════════════
    # NEW FEATURE: ADMIN PANEL, ANALYTICS & EXPORTS
    # ══════════════════════════════════════════════════════════════════════
    path('admin-panel/', views.admin_panel, name='admin_panel'),
    path('admin-panel/delete-user/<int:user_id>/', views.admin_delete_user, name='admin_delete_user'),
    path('api/admin/users/', views.api_admin_users, name='api_admin_users'),
    path('api/admin/delete-user/<int:user_id>/', views.api_admin_delete_user, name='api_admin_delete_user'),
    path('api/admin/users/<int:user_id>/toggle-active/', views.api_admin_toggle_user_active, name='api_admin_toggle_user_active'),
    path('api/admin/users/<int:user_id>/revoke-tokens/', views.api_admin_revoke_user_tokens, name='api_admin_revoke_user_tokens'),
    path('api/submit-feedback/', views.api_submit_feedback, name='api_submit_feedback'),
    path('api/feedback/', views.api_submit_feedback, name='api_feedback'),
    path('api/report-auth-bug/', views.api_report_auth_bug, name='api_report_auth_bug'),
    path('api/export/csv/', views.export_csv, name='export_csv'),
    path('api/export/pdf/', views.export_pdf, name='export_pdf'),
    path('api/export/json/', views.export_json, name='export_json'),
    path('api/import-statement/', views.api_import_statement, name='api_import_statement'),
    path('api/trigger-test-push/', views.api_trigger_test_push, name='api_trigger_test_push'),
    path('api/send-admin-push/', views.api_send_admin_push, name='api_send_admin_push'),
]

handler500 = 'tracker.views.server_error'