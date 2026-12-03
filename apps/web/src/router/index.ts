import { createRouter, createWebHistory } from 'vue-router'
import { Role } from '@forge/shared'
import { pinia } from '@/stores'
import { useAuthStore } from '@/stores/auth'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    guestOnly?: boolean
    roles?: Role[]
  }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      component: () => import('@/components/layout/AppLayout.vue'),
      meta: { requiresAuth: true },
      children: [
        {
          path: '',
          name: 'dashboard',
          component: () => import('@/views/DashboardView.vue'),
        },
        {
          path: 'analytics',
          name: 'analytics',
          component: () => import('@/views/AnalyticsView.vue'),
          meta: { roles: [Role.Owner, Role.Admin] },
        },
        {
          path: 'members',
          name: 'members',
          component: () => import('@/views/MembersView.vue'),
        },
        {
          path: 'members/:id',
          name: 'member-detail',
          component: () => import('@/views/MemberDetailView.vue'),
        },
        {
          path: 'membership',
          name: 'membership',
          component: () => import('@/views/MembershipView.vue'),
        },
        {
          path: 'payments',
          name: 'payments',
          component: () => import('@/views/PaymentsView.vue'),
          meta: { roles: [Role.Owner, Role.Admin, Role.Member] },
        },
        {
          path: 'exercises',
          name: 'exercises',
          component: () => import('@/views/ExercisesView.vue'),
        },
        {
          path: 'programs',
          name: 'programs',
          component: () => import('@/views/ProgramsView.vue'),
          meta: { roles: [Role.Owner, Role.Admin, Role.Trainer] },
        },
        {
          path: 'programs/:id',
          name: 'program-detail',
          component: () => import('@/views/ProgramDetailView.vue'),
          meta: { roles: [Role.Owner, Role.Admin, Role.Trainer] },
        },
        {
          path: 'assignments',
          name: 'assignments',
          component: () => import('@/views/AssignmentsView.vue'),
        },
        {
          path: 'workout',
          name: 'workout',
          component: () => import('@/views/WorkoutView.vue'),
        },
        {
          path: 'workout/:id',
          name: 'workout-session',
          component: () => import('@/views/WorkoutSessionView.vue'),
        },
        {
          path: 'progress',
          name: 'progress',
          component: () => import('@/views/ProgressView.vue'),
        },
        {
          path: 'attendance',
          name: 'attendance',
          component: () => import('@/views/AttendanceView.vue'),
        },
        {
          path: 'body-metrics',
          name: 'body-metrics',
          component: () => import('@/views/BodyMetricsView.vue'),
        },
        {
          path: 'notifications',
          name: 'notifications',
          component: () => import('@/views/NotificationCenterView.vue'),
        },
        {
          path: 'users',
          name: 'users',
          component: () => import('@/views/UsersView.vue'),
          meta: { roles: [Role.Owner, Role.Admin] },
        },
        {
          path: 'settings',
          name: 'settings',
          component: () => import('@/views/SettingsView.vue'),
          meta: { roles: [Role.Owner, Role.Admin] },
        },
      ],
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/LoginView.vue'),
      meta: { guestOnly: true },
    },
    {
      path: '/forgot-password',
      name: 'forgot-password',
      component: () => import('@/views/ForgotPasswordView.vue'),
      meta: { guestOnly: true },
    },
    {
      path: '/reset-password',
      name: 'reset-password',
      component: () => import('@/views/ResetPasswordView.vue'),
    },
    {
      path: '/forbidden',
      name: 'forbidden',
      component: () => import('@/views/ForbiddenView.vue'),
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/NotFoundView.vue'),
    },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuthStore(pinia)

  if (auth.token && !auth.user) {
    await auth.fetchMe()
  }

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    const query = to.fullPath !== '/' ? { redirect: to.fullPath } : undefined
    return { name: 'login', query }
  }

  if (to.meta.guestOnly && auth.isAuthenticated) {
    return { name: 'dashboard' }
  }

  if (to.meta.roles && auth.user && !to.meta.roles.includes(auth.user.role)) {
    return { name: 'forbidden' }
  }
})

export default router
