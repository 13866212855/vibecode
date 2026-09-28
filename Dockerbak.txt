FROM node:20-bookworm

WORKDIR /app

# Copy dependency manifests
COPY package*.json ./

# Install dependencies (better-sqlite3 rebuild support if needed)
RUN npm install --build-from-source=better-sqlite3

# Copy all project files
COPY . .

# Build Next.js application
RUN npm run build

# Set production environment variables
ENV NODE_ENV=production
ENV PORT=3000

# Expose port
EXPOSE 3000

# Start command
CMD ["npm", "run", "start"]
