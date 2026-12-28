export const FULL_STACK_PYTHON_SLUG = 'full-stack-python-development';
export const FULL_STACK_PYTHON_FEE_PKR = 2800;
export const FULL_STACK_ROADMAP = [
  { label: 'Module 1', title: 'Python Basics', text: 'The Batch 9 Python Crash Course outline: variables, conditions, loops, functions, data structures and problem solving.', topics: ['Python setup and syntax','Conditions and loops','Functions and data structures','Mini projects'] },
  { label: 'Module 2', title: 'Advanced Python', text: 'Object oriented programming and asynchronous Python in depth, so your code is clean, reusable and fast.', topics: ['OOP: classes and inheritance','Async and await','APIs and files','Error handling and testing'] },
] as const;
export const FULL_STACK_TRACKS = [
  { label: 'Choice A', title: 'AI Engineering', text: 'A detailed RAG system, not a simple vector database query. Build agents with LangChain and LangGraph.', topics: ['Detailed RAG pipelines','Embeddings and vector databases','LangChain agents','LangGraph workflows'] },
  { label: 'Choice B', title: 'Full Stack Development', text: 'Build complete web applications from backend to frontend.', topics: ['FastAPI','Django','React with TypeScript','Databases and authentication'] },
] as const;
export const FULL_STACK_FINAL = { label: 'Module 3', title: 'Git, DevOps and Projects', text: 'Both tracks join again for Git, Docker, GitHub and AWS, then build portfolio projects.', topics: ['Git and GitHub','Docker','AWS deployment','Final projects'] } as const;
