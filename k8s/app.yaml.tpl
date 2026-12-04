apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${PROJECT_NAME}
  namespace: ${NAMESPACE}
  labels:
    app.kubernetes.io/name: ${PROJECT_NAME}
    app.kubernetes.io/managed-by: autodeployers
spec:
  replicas: ${REPLICAS}
  revisionHistoryLimit: 3
  progressDeadlineSeconds: 300
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxUnavailable: 0
      maxSurge: 1
  selector:
    matchLabels:
      app.kubernetes.io/name: ${PROJECT_NAME}
  template:
    metadata:
      labels:
        app.kubernetes.io/name: ${PROJECT_NAME}
    spec:
      automountServiceAccountToken: false
      imagePullSecrets:
        - name: dockerhub-registry
      securityContext:
        seccompProfile:
          type: RuntimeDefault
      containers:
        - name: app
          image: ${IMAGE}
          imagePullPolicy: IfNotPresent
          ports:
            - name: http
              containerPort: ${APP_PORT}
              protocol: TCP
          securityContext:
            runAsNonRoot: true
            runAsUser: 10001
            runAsGroup: 10001
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: false
            capabilities:
              drop: ["ALL"]
          resources:
            requests:
              cpu: 50m
              memory: 64Mi
            limits:
              cpu: 500m
              memory: 256Mi
          startupProbe:
            tcpSocket:
              port: http
            periodSeconds: 5
            failureThreshold: 30
          readinessProbe:
            tcpSocket:
              port: http
            periodSeconds: 10
            failureThreshold: 3
          livenessProbe:
            tcpSocket:
              port: http
            periodSeconds: 20
            failureThreshold: 3
---
apiVersion: v1
kind: Service
metadata:
  name: ${PROJECT_NAME}
  namespace: ${NAMESPACE}
  labels:
    app.kubernetes.io/name: ${PROJECT_NAME}
spec:
  type: NodePort
  selector:
    app.kubernetes.io/name: ${PROJECT_NAME}
  ports:
    - name: http
      port: 80
      targetPort: http
      nodePort: ${NODE_PORT}
      protocol: TCP
