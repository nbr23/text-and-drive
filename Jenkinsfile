pipeline {
    agent any
    options {
        disableConcurrentBuilds()
    }
    stages {
        stage('Checkout'){
            steps {
                checkout scm
            }
        }
        stage('Test') {
            when {
                branch 'master'
                not { changelog '^skip-tests.*' }
            }
            steps {
                sh 'docker build --target test .'
            }
        }
        stage('Prep buildx') {
            when { branch 'master' }
            steps {
                script {
                    env.BUILDX_BUILDER = getBuildxBuilder();
                }
            }
        }
        stage('Dockerhub login') {
            when { branch 'master' }
            steps {
                withCredentials([usernamePassword(credentialsId: 'dockerhub', usernameVariable: 'DOCKERHUB_CREDENTIALS_USR', passwordVariable: 'DOCKERHUB_CREDENTIALS_PSW')]) {
                    sh 'printf "%s" "$DOCKERHUB_CREDENTIALS_PSW" | docker login -u "$DOCKERHUB_CREDENTIALS_USR" --password-stdin'
                }
            }
        }
        stage('Build Docker Image') {
            when { branch 'master' }
            steps {
                sh '''#!/usr/bin/env bash
                    set -euo pipefail
                    revision="$(git rev-parse --short HEAD)"
                    docker buildx build --pull --builder "$BUILDX_BUILDER" --platform linux/arm64,linux/amd64 \\
                        -t nbr23/text-and-drive:latest -t "nbr23/text-and-drive:$revision" --push .
                    '''
            }
        }
        stage('Sync github repos') {
            when { branch 'master' }
            steps {
                ghSync()
            }
        }
    }
}
